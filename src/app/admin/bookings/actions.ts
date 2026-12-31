"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { getSession, requireArea } from "@/lib/auth/session"
import { createRefund, paystackConfigured } from "@/lib/paystack/client"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Runs as the signed-in coordinator (two-step sign-in). The database applies the cancellation rules,
// caps the amount and writes the audit log; this file only talks to Paystack.
async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  kickOutbox() // whatever this action queues (refund, decision, payout, offer) goes out after the response
  return createClient()
}

const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

const refundInput = z.object({
  bookingId: z.uuid(),
  who: z.enum(["family", "caregiver", "other"]),
  noShow: z.boolean(),
  reason: z.string().trim().min(5, "Write the reason").max(500),
  amountKobo: z.number().int().positive().nullable(),
})
export type RefundInput = z.infer<typeof refundInput>

export type RefundPreview = {
  paidKobo: number
  alreadyRefundedKobo: number
  refundKobo: number
  caregiverShareKobo: number | null
  rule: string
}

export async function previewRefund(input: Pick<RefundInput, "bookingId" | "who" | "noShow">): Promise<{ ok: true; preview: RefundPreview } | ActionResult> {
  const parsed = refundInput.pick({ bookingId: true, who: true, noShow: true }).safeParse(input)
  if (!parsed.success) return FAILED
  const supabase = await staff()
  const { data, error } = await supabase
    .rpc("refund_quote", { p_booking_id: parsed.data.bookingId, p_who: parsed.data.who, p_no_show: parsed.data.noShow })
    .single()
  if (error || !data) return error?.code === "P0001" ? { ok: false, message: error.message } : FAILED
  return {
    ok: true,
    preview: {
      paidKobo: Number(data.paid_kobo),
      alreadyRefundedKobo: Number(data.already_refunded_kobo),
      refundKobo: Number(data.refund_kobo),
      caregiverShareKobo: data.caregiver_share_kobo === null ? null : Number(data.caregiver_share_kobo),
      rule: data.rule,
    },
  }
}

/**
 * Records the refund (and the cancellation) in the database first, then asks Paystack to send the money.
 * If Paystack refuses, the refund is marked failed and a money flag is raised for a coordinator.
 * Paystack's refund.processed webhook marks it sent.
 */
export async function issueRefund(input: RefundInput): Promise<ActionResult> {
  const parsed = refundInput.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [i.path[0] === "amountKobo" ? "amount" : String(i.path[0]), i.message])) }
  if (!paystackConfigured()) return { ok: false, message: "Paystack is not connected, so no refund can be sent." }
  const v = parsed.data
  const supabase = await staff()
  const { data, error } = await supabase
    .rpc("create_refund", {
      p_booking_id: v.bookingId,
      p_who: v.who,
      p_reason: v.reason,
      p_no_show: v.noShow,
      ...(v.who === "other" && v.amountKobo ? { p_amount_kobo: v.amountKobo } : {}),
    })
    .single()
  if (error || !data) {
    if (error?.code !== "P0001") return FAILED
    return error.hint ? { ok: false, fieldErrors: { [error.hint]: error.message } } : { ok: false, message: error.message }
  }

  let message: string | undefined
  try {
    const { refundId } = await createRefund(data.paystack_reference, Number(data.amount_kobo))
    await supabase.rpc("set_refund_result", { p_refund_id: data.refund_id, p_paystack_refund_id: refundId, p_failed: false })
  } catch (e) {
    const reason = e instanceof Error ? e.message : "Unknown error"
    await supabase.rpc("set_refund_result", { p_refund_id: data.refund_id, p_paystack_refund_id: "", p_failed: true })
    await supabase.from("reconciliation_flags").insert({
      kind: "refund_failed",
      paystack_reference: data.paystack_reference,
      booking_id: v.bookingId,
      details: { refund_id: data.refund_id, amount_kobo: Number(data.amount_kobo), paystack_error: reason.slice(0, 300) },
    })
    message = `The booking is cancelled, but Paystack refused the refund: ${reason.slice(0, 200)}. It is listed under Money for follow-up.`
  }
  revalidatePath(`/admin/bookings/${v.bookingId}`)
  revalidatePath("/admin/bookings")
  revalidatePath("/admin/money")
  return message ? { ok: false, message } : { ok: true }
}

export async function resolveFlag(flagId: string, note: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(flagId).success) return FAILED
  const text = note.trim()
  if (text.length < 5) return { ok: false, fieldErrors: { note: "Write what you found or did" } }
  const supabase = await staff()
  const me = (await getSession())?.profile.id
  const { error } = await supabase
    .from("reconciliation_flags")
    .update({ resolved_at: new Date().toISOString(), resolution_note: text.slice(0, 1000), resolved_by: me ?? null })
    .eq("id", flagId)
    .is("resolved_at", null)
  if (error) return FAILED
  revalidatePath("/admin/money")
  revalidatePath("/admin")
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Offers (build step 8)
// ---------------------------------------------------------------------------
/** The caregiver answered by phone. */
export async function recordOfferAnswer(bookingId: string, offerId: string, accept: boolean, reason: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(offerId).success || !z.uuid().safeParse(bookingId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("record_offer_answer", { p_offer_id: offerId, p_accept: accept, p_reason: reason.slice(0, 500) })
  if (error) return error.code === "P0001" ? { ok: false, message: error.message } : FAILED
  revalidatePath(`/admin/bookings/${bookingId}`)
  return { ok: true }
}

/** Sends the booking to the same caregiver again after the offer closed or was declined. */
export async function reopenOffer(bookingId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(bookingId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("reopen_offer", { p_booking_id: bookingId })
  if (error) return error.code === "P0001" ? { ok: false, message: error.message } : FAILED
  revalidatePath(`/admin/bookings/${bookingId}`)
  return { ok: true }
}

// ---------------------------------------------------------------------------
// After the shift (build step 9)
// ---------------------------------------------------------------------------
/**
 * Records the decision on an issue. For a dispute, the coordinator says how much of the disputed amount
 * the caregiver keeps; the rest comes off the payout and, if asked, is refunded to the family now.
 */
export async function resolveIssue(input: {
  bookingId: string
  issueId: string
  outcome: string
  caregiverKeepsKobo: number | null
  refundNow: boolean
}): Promise<ActionResult> {
  if (!z.uuid().safeParse(input.issueId).success || !z.uuid().safeParse(input.bookingId).success) return FAILED
  if (input.caregiverKeepsKobo !== null && (!Number.isSafeInteger(input.caregiverKeepsKobo) || input.caregiverKeepsKobo < 0))
    return { ok: false, fieldErrors: { keeps: "Enter an amount in naira" } }
  const supabase = await staff()
  const { data, error } = await supabase
    .rpc("resolve_issue", {
      p_issue_id: input.issueId,
      p_outcome: input.outcome,
      ...(input.caregiverKeepsKobo !== null ? { p_caregiver_keeps_kobo: input.caregiverKeepsKobo } : {}),
    })
    .single()
  if (error || !data) {
    if (error?.code !== "P0001") return FAILED
    return error.hint === "outcome" || error.hint === "keeps" ? { ok: false, fieldErrors: { [error.hint]: error.message } } : { ok: false, message: error.message }
  }
  revalidatePath(`/admin/bookings/${input.bookingId}`)
  revalidatePath("/admin/issues", "layout")
  revalidatePath("/admin/payouts")
  revalidatePath("/admin")
  const refund = Number(data.family_refund_kobo)
  if (refund > 0 && input.refundNow) {
    const res = await issueRefund({ bookingId: input.bookingId, who: "other", noShow: false, reason: `Issue decision: ${input.outcome}`.slice(0, 500), amountKobo: refund })
    if (!res.ok) return { ok: false, message: `Decision recorded, but the refund did not go through: ${res.message ?? "check the booking"}` }
  }
  return { ok: true }
}

export async function releasePayouts(ids: string[]): Promise<ActionResult & { count?: number; kobo?: number }> {
  const parsed = z.array(z.uuid()).min(1, "Choose at least one payout").max(200).safeParse(ids)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Choose at least one payout" }
  const supabase = await staff()
  const { data, error } = await supabase.rpc("release_payouts", { p_payout_ids: parsed.data }).single()
  if (error || !data) return error?.code === "P0001" ? { ok: false, message: error.message } : FAILED
  revalidatePath("/admin/payouts")
  revalidatePath("/admin")
  return { ok: true, count: data.payouts_released, kobo: Number(data.kobo_released) }
}

/** Sends a failed payout again from the Loving Keepers balance (the 5-minute job picks it up). */
export async function retryPayout(payoutId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(payoutId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("retry_payout", { p_payout_id: payoutId })
  if (error) return error.code === "P0001" ? { ok: false, message: error.message } : FAILED
  revalidatePath("/admin/payouts")
  return { ok: true, message: "Queued. It goes out within a few minutes." }
}

export async function setReviewVisible(bookingId: string, reviewId: string, visible: boolean): Promise<ActionResult> {
  if (!z.uuid().safeParse(reviewId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.from("reviews").update({ visible }).eq("id", reviewId)
  if (error) return FAILED
  revalidatePath(`/admin/bookings/${bookingId}`)
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Admin console (build step 11)
// ---------------------------------------------------------------------------
const SEVERITY = z.enum(["low", "medium", "high", "critical"])

function dbError(error: { code?: string; message: string; hint?: string } | null, fields: string[]): ActionResult {
  if (error?.code !== "P0001") return FAILED
  return error.hint && fields.includes(error.hint)
    ? { ok: false, fieldErrors: { [error.hint]: error.message } }
    : { ok: false, message: error.message }
}

/** Owner, severity, "investigating" and a note. Notes are added with the time and the coordinator's name. */
export async function updateIssue(input: {
  issueId: string
  ownerId: string | null
  severity: string | null
  investigating: boolean | null
  note: string
}): Promise<ActionResult> {
  const parsed = z
    .object({
      issueId: z.uuid(),
      ownerId: z.uuid().nullable(),
      severity: SEVERITY.nullable(),
      investigating: z.boolean().nullable(),
      note: z.string().max(2000),
    })
    .safeParse(input)
  if (!parsed.success) return FAILED
  const v = parsed.data
  if (!v.ownerId && !v.severity && v.investigating === null && !v.note.trim())
    return { ok: false, fieldErrors: { note: "Change something or write a note" } }
  const supabase = await staff()
  const { error } = await supabase.rpc("update_issue", {
    p_issue_id: v.issueId,
    ...(v.ownerId ? { p_owner_id: v.ownerId } : {}),
    ...(v.severity ? { p_severity: v.severity } : {}),
    ...(v.investigating !== null ? { p_investigating: v.investigating } : {}),
    p_note: v.note,
  })
  if (error) return dbError(error, ["owner", "severity"])
  revalidatePath("/admin/issues", "layout")
  revalidatePath("/admin")
  return { ok: true }
}

const logInput = z.object({
  bookingId: z.uuid(),
  type: z.enum(["complaint", "dispute", "incident"]),
  severity: SEVERITY,
  description: z.string().trim().min(10, "Describe what was reported").max(2000),
  disputedKobo: z.number().int().min(0),
})

/** An issue reported by phone or WhatsApp, logged against the booking. */
export async function logIssue(input: z.input<typeof logInput>): Promise<ActionResult & { id?: string }> {
  const parsed = logInput.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) }
  const v = parsed.data
  const supabase = await staff()
  const { data, error } = await supabase.rpc("log_issue", {
    p_booking_id: v.bookingId,
    p_type: v.type,
    p_severity: v.severity,
    p_description: v.description,
    p_disputed_kobo: v.disputedKobo,
  })
  if (error || !data) return dbError(error, ["type", "severity", "description", "amount"])
  revalidatePath(`/admin/bookings/${v.bookingId}`)
  revalidatePath("/admin/issues", "layout")
  revalidatePath("/admin")
  return { ok: true, id: data }
}

const replaceInput = z.object({
  bookingId: z.uuid(),
  caregiverId: z.uuid({ message: "Choose a caregiver" }),
  reason: z.string().trim().min(5, "Write the reason").max(500),
  strike: z.boolean(),
})

/**
 * Gives the booking to another suitable caregiver, who gets a new offer. The database checks they are free for
 * every visit, moves the payout and, in split mode after payment, raises a money flag for the first caregiver's share.
 */
export async function replaceCaregiver(input: z.input<typeof replaceInput>): Promise<ActionResult> {
  const parsed = replaceInput.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) }
  const v = parsed.data
  const supabase = await staff()
  const { error } = await supabase.rpc("replace_caregiver", {
    p_booking_id: v.bookingId,
    p_new_caregiver_id: v.caregiverId,
    p_reason: v.reason,
    p_strike: v.strike,
  })
  if (error) return dbError(error, ["caregiver", "reason"])
  revalidatePath(`/admin/bookings/${v.bookingId}`)
  revalidatePath("/admin/bookings")
  revalidatePath("/admin/money")
  revalidatePath("/admin")
  return { ok: true }
}
