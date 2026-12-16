import { createAdminClient } from "@/lib/supabase/admin"
import { dispatchOutbox } from "@/lib/notify/outbox"

// Called every 5 minutes by pg_cron in Supabase (and safe to call any time with CRON_SECRET):
// queue the 24-hour and 2-hour visit reminders that are due, then send everything queued.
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
  try {
    const sent = await dispatchOutbox({ max: 500, deadlineMs: 45_000 })
    return Response.json({ reminders: reminders ?? 0, ...sent })
  } catch (e) {
    console.error("Sending messages failed", e instanceof Error ? e.message : e)
    return new Response("Sending failed", { status: 500 })
  }
}

export const GET = handle
export const POST = handle
