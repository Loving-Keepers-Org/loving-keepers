import "server-only"
import { initiateTransfer, paystackConfigured, verifyTransfer, type TransferResult } from "@/lib/paystack/client"
import type { createAdminClient } from "@/lib/supabase/admin"

type Db = ReturnType<typeof createAdminClient>

/**
 * Pays caregivers from the Loving Keepers Paystack balance (payment mode hold_and_release). Run by
 * the 5-minute job. The database decides what is due (claim_payout_transfers queues one transfer per
 * due payout, and does nothing in split mode); this sends each one and records Paystack's answer.
 * A queued transfer is checked with Paystack before sending, so a run that crashed after sending
 * never pays twice (Paystack also refuses a second transfer with the same reference).
 */
export async function sendDuePayouts(db: Db): Promise<{ sent: number; failed: number; checked: number }> {
  const out = { sent: 0, failed: 0, checked: 0 }
  if (!paystackConfigured()) return out

  const { data: queue, error } = await db.rpc("claim_payout_transfers", { p_max: 50 })
  if (error) {
    console.error("Payout queue failed", error.message)
    return out
  }
  for (const t of queue ?? []) {
    try {
      const result =
        (await verifyTransfer(t.reference)) ??
        (await initiateTransfer({
          amountKobo: Number(t.amount_kobo),
          recipientCode: t.recipient_code,
          reference: t.reference,
          reason: "Loving Keepers care payout",
        }))
      await record(db, t.reference, result)
      if (result.status === "failed" || result.status === "reversed") out.failed++
      else out.sent++
    } catch (e) {
      // Left queued: the next run checks it with Paystack and tries again.
      console.error("Payout transfer failed to send", t.reference, e instanceof Error ? e.message : e)
    }
  }

  // Transfers Paystack has not settled within an hour: ask, in case a webhook went missing.
  const { data: stale } = await db
    .from("payout_transfers")
    .select("reference")
    .eq("status", "sent")
    .lt("updated_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .limit(50)
  for (const t of stale ?? []) {
    try {
      const result = await verifyTransfer(t.reference)
      if (result) await record(db, t.reference, result)
      out.checked++
    } catch (e) {
      console.error("Payout transfer check failed", t.reference, e instanceof Error ? e.message : e)
    }
  }
  return out
}

async function record(db: Db, reference: string, r: TransferResult) {
  const { error } = await db.rpc("record_payout_transfer", {
    p_reference: reference,
    p_status: r.status,
    p_transfer_code: r.transferCode ?? undefined,
    p_reason: r.reason ?? undefined,
  })
  if (error) throw new Error(error.message)
}
