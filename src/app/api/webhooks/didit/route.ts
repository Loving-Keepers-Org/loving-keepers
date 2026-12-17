import { createAdminClient } from "@/lib/supabase/admin"
import { verifyWebhook } from "@/lib/didit/client"

// Didit webhook: the only place a NIN check result is decided. Order matters:
// 1. Check X-Signature-V2 and the signed timestamp (refuse replays older than 5 minutes).
// 2. Ignore an event already processed (Didit keeps the same event_id when it retries).
// 3. Record the session status; a final status becomes an "id" check for the coordinators.
// The decision payload holds the NIN, so it is never stored or logged.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const raw = await request.text()
  const event = verifyWebhook(raw, request.headers.get("x-signature-v2"))
  if (!event) return new Response("Invalid signature", { status: 401 })
  if (!event.event_id) return new Response("Bad payload", { status: 400 })

  const db = createAdminClient()
  const { data: seen } = await db.from("didit_events").select("processed_at").eq("event_id", event.event_id).maybeSingle()
  if (seen?.processed_at) return Response.json({ ok: true, duplicate: true })
  if (!seen) {
    const { error } = await db.from("didit_events").insert({
      event_id: event.event_id,
      webhook_type: event.webhook_type ?? "unknown",
      session_id: event.session_id ?? null,
      status: event.status ?? null,
    })
    // A unique-key clash means a parallel delivery is handling it.
    if (error && error.code !== "23505") return new Response("Could not store event", { status: 500 })
  }

  if (event.webhook_type === "status.updated" && event.session_id && event.status) {
    const { error } = await db.rpc("record_didit_status", { p_session_id: event.session_id, p_status: event.status })
    if (error) {
      console.error("Didit webhook failed", event.status, error.message)
      return new Response("Processing failed", { status: 500 }) // Didit retries twice
    }
  }

  await db.from("didit_events").update({ processed_at: new Date().toISOString() }).eq("event_id", event.event_id)
  return Response.json({ ok: true })
}
