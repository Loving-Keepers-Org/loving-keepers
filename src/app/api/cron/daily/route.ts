import { createAdminClient } from "@/lib/supabase/admin"
import { listSuccessfulTransactions, paystackConfigured } from "@/lib/paystack/client"
import { dispatchOutbox } from "@/lib/notify/outbox"
import { pingIndexNow } from "@/lib/seo/indexnow"

// Daily job (Vercel cron, 06:00 UTC = 07:00 Lagos):
// 1. Reconciliation: Paystack's successful transactions for the last two days against our payments.
//    Differences become flags for an admin on /admin/money. Two days overlap so nothing near
//    midnight is missed; a flag is only written once.
// 2. Payouts whose 24 hours after check-out have passed become eligible; review windows that ended complete.
// 3. Messages: see below.
// 4. Retention: files of caregiver applicants rejected more than 6 months ago are deleted (privacy notice).
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 })
  }
  const db = createAdminClient()
  const result: Record<string, unknown> = {}

  if (paystackConfigured()) {
    const to = new Date()
    const from = new Date(to.getTime() - 2 * 24 * 60 * 60 * 1000)
    try {
      const transactions = await listSuccessfulTransactions(from, to)
      const { data, error } = await db.rpc("reconcile_paystack_day", {
        p_from: from.toISOString(),
        p_to: new Date(to.getTime() - 60 * 60 * 1000).toISOString(), // leave the last hour to the webhook
        p_transactions: transactions,
      })
      if (error) throw new Error(error.message)
      result.reconciliation = { checked: transactions.length, flagged: data }
    } catch (e) {
      console.error("Reconciliation failed", e instanceof Error ? e.message : e)
      result.reconciliation = { error: "failed" }
    }
  }

  const { data: payouts, error } = await db.rpc("refresh_due_payouts")
  result.payouts = error ? { error: "failed" } : { checked: payouts }
  if (error) console.error("Payout refresh failed", error.message)

  // 3. Keep the 5-minute sender's token in Supabase Vault in step with CRON_SECRET, then send anything
  //    still queued (the fallback if the 5-minute job is not running).
  const { error: syncError } = await db.rpc("sync_cron_secret", { p_secret: secret })
  if (syncError) console.error("Scheduler token sync failed", syncError.message)
  try {
    await db.rpc("enqueue_reminders")
    // Documents about to expire, applications left unfinished.
    const { error: noticeError } = await db.rpc("enqueue_daily_notices")
    if (noticeError) console.error("Daily notices failed", noticeError.message)
    result.notifications = await dispatchOutbox({ max: 500, deadlineMs: 25_000 })
  } catch (e) {
    console.error("Sending messages failed", e instanceof Error ? e.message : e)
    result.notifications = { error: "failed" }
  }
  // 4. Remove the files first, then the records, so a failed removal is tried again tomorrow.
  try {
    const { data: due, error: dueError } = await db.rpc("retention_due_files")
    if (dueError) throw new Error(dueError.message)
    const removed: typeof due = []
    for (const bucket of ["caregiver-documents", "caregiver-photos"]) {
      const files = (due ?? []).filter((f) => f.bucket === bucket)
      if (!files.length) continue
      const { error: rmError } = await db.storage.from(bucket).remove(files.map((f) => f.storage_path))
      if (rmError) console.error("Retention: file removal failed", bucket, rmError.message)
      else removed.push(...files)
    }
    const { data: forgotten, error: forgetError } = await db.rpc("forget_documents", {
      p_document_ids: removed.flatMap((f) => (f.document_id ? [f.document_id] : [])),
      p_photo_caregiver_ids: removed.flatMap((f) => (f.document_id ? [] : [f.caregiver_id])),
    })
    if (forgetError) throw new Error(forgetError.message)
    result.retention = { due: due?.length ?? 0, deleted: forgotten }
  } catch (e) {
    console.error("Retention failed", e instanceof Error ? e.message : e)
    result.retention = { error: "failed" }
  }

  // 5. Old rate-limit counters (older than two days) are cleared.
  const { data: purged, error: purgeError } = await db.rpc("purge_rate_hits")
  result.rateLimits = purgeError ? { error: "failed" } : { cleared: purged }

  // Posts that went live or changed in the last day (scheduled ones included) go to IndexNow.
  const since = new Date(Date.now() - 26 * 3_600_000).toISOString()
  const { data: fresh } = await db.from("blog_posts").select("slug").eq("status", "published").lte("published_at", new Date().toISOString()).or(`published_at.gte.${since},updated_at.gte.${since}`).limit(500)
  if (fresh?.length) await pingIndexNow([...fresh.map((p) => `/blog/${p.slug}`), "/blog"])
  result.indexnow = fresh?.length ?? 0

  const { data: scheduler } = await db.rpc("scheduler_status")
  result.scheduler = scheduler

  return Response.json(result)
}
