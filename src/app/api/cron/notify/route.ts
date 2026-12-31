import { createAdminClient } from "@/lib/supabase/admin"
import { dispatchOutbox } from "@/lib/notify/outbox"
import { sendDuePayouts } from "@/lib/payouts/send"

// Called every 5 minutes by pg_cron in Supabase (and safe to call any time with CRON_SECRET):
// queue the 24-hour and 2-hour visit reminders that are due, pass on declined or lapsed offers, then
// send everything queued.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 })
  }
  const db = createAdminClient()
  const { data: reminders, error } = await db.rpc("enqueue_reminders")
  if (error) console.error("Reminder queueing failed", error.message)
  // Pass declined or lapsed offers to the next caregiver on the family's list, or alert the team.
  const { error: sweepError } = await db.rpc("sweep_offers")
  if (sweepError) console.error("Offer sweep failed", sweepError.message)
  // Pay caregivers whose payouts are due, from the Loving Keepers balance (does nothing in split mode).
  const payouts = await sendDuePayouts(db).catch((e) => {
    console.error("Payouts failed", e instanceof Error ? e.message : e)
    return null
  })
  try {
    const sent = await dispatchOutbox({ max: 500, deadlineMs: 45_000 })
    return Response.json({ reminders: reminders ?? 0, payouts, ...sent })
  } catch (e) {
    console.error("Sending messages failed", e instanceof Error ? e.message : e)
    return new Response("Sending failed", { status: 500 })
  }
}

export const GET = handle
export const POST = handle
