import { createAdminClient } from "@/lib/supabase/admin"
import { listSuccessfulTransactions, paystackConfigured } from "@/lib/paystack/client"
import { dispatchOutbox } from "@/lib/notify/outbox"

// Daily job (Vercel cron, 06:00 UTC = 07:00 Lagos):
// 1. Reconciliation: Paystack's successful transactions for the last two days against our payments.
//    Differences become flags for an admin on /admin/money. Two days overlap so nothing near
//    midnight is missed; a flag is only written once.
// 2. Payouts whose 24 hours after check-out have passed become eligible; review windows that ended complete.
// 3. Messages: see below.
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
    result.notifications = await dispatchOutbox({ max: 500, deadlineMs: 25_000 })
  } catch (e) {
    console.error("Sending messages failed", e instanceof Error ? e.message : e)
    result.notifications = { error: "failed" }
  }
  const { data: scheduler } = await db.rpc("scheduler_status")
  result.scheduler = scheduler

  return Response.json(result)
}
