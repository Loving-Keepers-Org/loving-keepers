import { createAdminClient } from "@/lib/supabase/admin"
import { kickOutbox } from "@/lib/notify/outbox"
import { verifyTransaction, verifyTransfer, verifyWebhookSignature } from "@/lib/paystack/client"
import type { Json } from "@/lib/supabase/database.types"

// Paystack webhook. Order matters (PRD "Payments"):
// 1. Check the x-paystack-signature header against the raw body.
// 2. Ignore an event already processed (Paystack retries until it gets a 200).
// 3. For a charge, ask Paystack's verify API for the real status and amount, and record only that.
//    Transfers to caregivers (references LKT-...) are checked the same way.
// The success page a family returns to never confirms a booking; only this does.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type PaystackEvent = {
  event?: string
  data?: {
    id?: number | string
    reference?: string
    transaction_reference?: string
    refund_reference?: string
    status?: string
  }
}

export async function POST(request: Request) {
  const raw = await request.text()
  if (!verifyWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 })
  }
  let event: PaystackEvent
  try {
    event = JSON.parse(raw) as PaystackEvent
  } catch {
    return new Response("Bad payload", { status: 400 })
  }
  const type = event.event ?? "unknown"
  const key = `${type}:${event.data?.id ?? event.data?.reference ?? event.data?.refund_reference ?? "none"}`

  const db = createAdminClient()
  const { data: seen } = await db.from("paystack_events").select("id, processed_at").eq("event_key", key).maybeSingle()
  if (seen?.processed_at) return Response.json({ ok: true, duplicate: true })
  if (!seen) {
    const { error } = await db.from("paystack_events").insert({ event_key: key, event_type: type, payload: event as unknown as { [key: string]: Json } })
    // A unique-key clash means a parallel delivery is handling it.
    if (error && error.code !== "23505") return new Response("Could not store event", { status: 500 })
  }

  try {
    if (type === "charge.success" && event.data?.reference) {
      const tx = await verifyTransaction(event.data.reference)
      // Placement fees (LKP-...) are not booking payments: they mark a placement enquiry paid.
      const placement = tx.reference.startsWith("LKP-")
      if (tx.status === "success" && placement) {
        const { error } = await db.rpc("record_placement_charge", {
          p_reference: tx.reference,
          p_amount_kobo: tx.amountKobo,
          p_currency: tx.currency,
          p_channel: tx.channel ?? "",
          p_paid_at: tx.paidAt ?? new Date().toISOString(),
          p_raw: tx.raw as Json,
        })
        if (error) throw new Error(error.message)
      } else if (placement && (tx.status === "failed" || tx.status === "abandoned")) {
        await db.rpc("record_placement_charge_failed", { p_reference: tx.reference, p_raw: tx.raw as Json })
      } else if (tx.status === "success") {
        const { error } = await db.rpc("record_paystack_charge", {
          p_reference: tx.reference,
          p_amount_kobo: tx.amountKobo,
          p_currency: tx.currency,
          p_card_country: tx.cardCountry ?? "",
          p_channel: tx.channel ?? "",
          p_paid_at: tx.paidAt ?? new Date().toISOString(),
          p_raw: tx.raw as Json,
        })
        if (error) throw new Error(error.message)
      } else if (tx.status === "failed" || tx.status === "abandoned") {
        await db.rpc("record_paystack_charge_failed", { p_reference: tx.reference, p_raw: tx.raw as Json })
      }
    } else if (type === "refund.processed" || type === "refund.failed") {
      const { error } = await db.rpc("record_paystack_refund", {
        p_paystack_refund_id: String(event.data?.id ?? event.data?.refund_reference ?? ""),
        p_transaction_reference: event.data?.transaction_reference ?? "",
        p_status: type === "refund.processed" ? "processed" : "failed",
        p_raw: (event.data ?? {}) as Json,
      })
      if (error) throw new Error(error.message)
    } else if ((type === "transfer.success" || type === "transfer.failed" || type === "transfer.reversed") && event.data?.reference?.startsWith("LKT-")) {
      // A caregiver payout from the Loving Keepers balance. As with charges, ask Paystack for the
      // real status rather than trusting the event body.
      const t = await verifyTransfer(event.data.reference)
      if (t) {
        const { error } = await db.rpc("record_payout_transfer", {
          p_reference: event.data.reference,
          p_status: t.status,
          p_transfer_code: t.transferCode ?? undefined,
          p_reason: t.reason ?? undefined,
        })
        if (error) throw new Error(error.message)
      }
    }
  } catch (e) {
    console.error("Paystack webhook failed", type, e instanceof Error ? e.message : e)
    return new Response("Processing failed", { status: 500 }) // Paystack will retry
  }

  await db.from("paystack_events").update({ processed_at: new Date().toISOString() }).eq("event_key", key)
  kickOutbox() // booking confirmed or refund sent: tell the people involved
  return Response.json({ ok: true })
}
