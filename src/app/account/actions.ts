"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { getFamily } from "@/lib/family/data"
import { formatNaira, nairaToKobo } from "@/lib/money"
import { initializeTransaction, paystackConfigured } from "@/lib/paystack/client"
import { kickOutbox } from "@/lib/notify/outbox"
import { raiseAlert, type AlertResult } from "@/lib/notify/shift"
import { normalisePhone } from "@/lib/phone"
import { fieldErrorsFrom, type ActionResult } from "@/lib/validation/auth"
import {
  consentSchema,
  contactSchema,
  passportSchema,
  quoteArgs,
  recipientSchema,
  requestSchema,
  type ConsentInput,
  type ContactInput,
  type PassportInput,
  type RecipientInput,
  type RequestInput,
} from "@/lib/validation/family"

const SAVE_FAILED: ActionResult = { ok: false, message: "We could not save that. Check your connection and try again." }
const uuid = z.uuid()

function refresh() {
  kickOutbox() // send anything the change queued (offer, cancellation, issue)
  revalidatePath("/account", "layout")
}

// ---------------------------------------------------------------------------
// The people you care for
// ---------------------------------------------------------------------------
export async function saveRecipient(id: string | null, input: RecipientInput): Promise<ActionResult> {
  const parsed = recipientSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  if (id && !uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase, profile } = await getFamily()
  const v = parsed.data
  const row = {
    name: v.name,
    age_band: v.ageBand,
    address: v.address,
    area_id: v.areaId,
    lat: v.lat ?? null,
    lng: v.lng ?? null,
    health_notes: v.healthNotes,
    mobility_notes: v.mobilityNotes,
    routines: v.routines,
    languages: v.languages,
    emergency_contact_name: v.emergencyContactName,
    emergency_contact_phone: v.emergencyContactPhone,
  }
  if (id) {
    const { error } = await supabase.from("care_recipients").update(row).eq("id", id)
    if (error) return SAVE_FAILED
    refresh()
    return { ok: true }
  }
  const { data, error } = await supabase
    .from("care_recipients")
    .insert({ ...row, family_profile_id: profile.id })
    .select("id")
    .single()
  if (error || !data) return SAVE_FAILED
  refresh()
  redirect(`/account/people/${data.id}?added=1#consent`)
}

export async function archiveRecipient(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { count } = await supabase
    .from("booking_requests")
    .select("id", { count: "exact", head: true })
    .eq("care_recipient_id", id)
    .in("status", ["requested", "shortlisted", "booked"])
  if (count) return { ok: false, message: "They have open requests or bookings. Cancel those first." }
  const { error } = await supabase.from("care_recipients").update({ archived_at: new Date().toISOString() }).eq("id", id)
  if (error) return SAVE_FAILED
  refresh()
  redirect("/account")
}

export async function recordConsent(id: string, input: ConsentInput): Promise<ActionResult> {
  const parsed = consentSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("record_care_consent", {
    p_recipient_id: id,
    p_basis: parsed.data.basis,
    p_consent_by: parsed.data.consentBy,
  })
  if (error) {
    if (error.hint === "basis") return { ok: false, fieldErrors: { basis: error.message } }
    if (error.hint === "consent_by") return { ok: false, fieldErrors: { consentBy: error.message } }
    return SAVE_FAILED
  }
  refresh()
  return { ok: true }
}

export async function savePassport(recipientId: string, input: PassportInput): Promise<ActionResult> {
  const parsed = passportSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  if (!uuid.safeParse(recipientId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  // The database numbers each saved version and records who saved it.
  const { error } = await supabase
    .from("support_passports")
    .upsert({ care_recipient_id: recipientId, ...parsed.data }, { onConflict: "care_recipient_id" })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true, message: "Passport saved." }
}

// ---------------------------------------------------------------------------
// Family Care Circle
// ---------------------------------------------------------------------------
export async function inviteContact(recipientId: string, input: ContactInput): Promise<ActionResult> {
  const parsed = contactSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  if (!uuid.safeParse(recipientId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("invite_care_contact", {
    p_recipient_id: recipientId,
    p_email: parsed.data.email,
    p_phone: parsed.data.phone ? normalisePhone(parsed.data.phone)! : "",
    p_can_manage: parsed.data.canManage,
  })
  if (error) {
    if (error.hint === "duplicate" || error.hint === "self") return { ok: false, fieldErrors: { email: error.message } }
    if (error.hint === "limit" || error.hint === "consent") return { ok: false, message: error.message }
    return SAVE_FAILED
  }
  refresh()
  return { ok: true }
}

export async function updateContact(id: string, change: { canManage?: boolean; remove?: boolean }): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const patch = change.remove
    ? { revoked_at: new Date().toISOString() }
    : { can_manage_bookings: Boolean(change.canManage) }
  const { error } = await supabase.from("authorised_contacts").update(patch).eq("id", id)
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function acceptCircle(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("accept_care_circle", { p_contact_id: id })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function leaveCircle(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("leave_care_circle", { p_contact_id: id })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Quotes and requests
// ---------------------------------------------------------------------------
export type Quote =
  | {
      ok: true
      service: string
      feePercent: string
      fee: string
      total: string
      hours: number
      minHours: number
      international: boolean
      assessmentFee: string | null
      transportAtCost: boolean
      needsReview: boolean
    }
  | { ok: false; message: string; field?: string }

/** The live price while the form is filled in, worked out by the database from the rate card. */
export async function getQuote(input: Pick<RequestInput, "serviceCode" | "mode" | "packageCode" | "packageKind" | "hours" | "weekdays">): Promise<Quote> {
  if (!input.serviceCode) return { ok: false, message: "Choose a service to see the price." }
  const { supabase } = await getFamily()
  const { data, error } = await supabase.rpc("quote_request", quoteArgs(input)).single()
  if (error || !data) {
    const field = error?.hint ?? undefined
    return { ok: false, message: error?.code === "P0001" ? error.message : "The price could not be worked out just now.", field }
  }
  return {
    ok: true,
    service: formatNaira(Number(data.service_kobo)),
    feePercent: `${data.fee_bps / 100}%`,
    fee: formatNaira(Number(data.fee_kobo)),
    total: formatNaira(Number(data.total_kobo)),
    hours: Number(data.hours),
    minHours: Number(data.min_hours),
    international: data.international,
    assessmentFee: Number(data.assessment_fee_kobo) > 0 ? formatNaira(Number(data.assessment_fee_kobo)) : null,
    transportAtCost: data.transport_at_cost,
    needsReview: data.needs_review,
  }
}

const REQUEST_FIELD: Record<string, string> = {
  service: "serviceCode",
  package: "packageCode",
  hours: "hours",
  weekdays: "weekdays",
  start: "startDate",
}

export async function createRequest(input: RequestInput): Promise<ActionResult> {
  const parsed = requestSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const v = parsed.data
  const { supabase } = await getFamily()
  const args = quoteArgs(v)
  const { data, error } = await supabase.rpc("create_booking_request", {
    p_recipient_id: v.recipientId,
    p_service_code: args.p_service_code,
    p_package_code: args.p_package_code,
    p_start_date: v.startDate,
    p_start_time: v.startTime,
    p_hours: args.p_hours,
    p_weekdays: args.p_weekdays,
    p_duties: v.duties,
    p_notes: v.notes,
  })
  if (error || !data) {
    if (error?.code === "P0001") {
      const field = error.hint ? REQUEST_FIELD[error.hint] : undefined
      return field ? { ok: false, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
    }
    if (error?.code === "42501") return { ok: false, fieldErrors: { recipientId: "Choose who the care is for" } }
    return SAVE_FAILED
  }
  refresh()
  redirect(`/account/requests/${data}?sent=1`)
}

export async function cancelRequest(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("cancel_booking_request", { p_request_id: id })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Choosing a caregiver
// ---------------------------------------------------------------------------
export async function chooseCaregiver(shortlistId: string): Promise<ActionResult> {
  if (!uuid.safeParse(shortlistId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("choose_caregiver", { p_shortlist_id: shortlistId })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Paying
// ---------------------------------------------------------------------------
/**
 * Prepares the payment with the server's amounts and sends the family to Paystack. The booking is
 * confirmed later, only by the verified webhook.
 */
export async function startCheckout(bookingId: string, international: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  if (!paystackConfigured()) return { ok: false, message: "Payments are not switched on yet. Please try again later." }
  const { data, error } = await supabase.rpc("prepare_checkout", { p_booking_id: bookingId, p_international: international }).single()
  if (error || !data) return { ok: false, message: error?.code === "P0001" ? error.message : SAVE_FAILED.message }
  if (!data.payer_email) return { ok: false, message: "Add an email address to your account to pay." }

  let url: string
  try {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
    const res = await initializeTransaction({
      email: data.payer_email,
      amountKobo: Number(data.amount_kobo),
      reference: data.reference,
      callbackUrl: `${site}/account/bookings/${bookingId}?paying=1`,
      subaccount: data.split ? data.subaccount_code : null,
      transactionChargeKobo: Number(data.transaction_charge_kobo),
      metadata: { booking_id: bookingId },
    })
    url = res.authorizationUrl
  } catch (e) {
    console.error("Paystack initialize failed", e instanceof Error ? e.message : e)
    return { ok: false, message: "Paystack could not start the payment. Nothing was charged. Try again in a minute." }
  }
  redirect(url)
}

/** Before paying: let this caregiver go and choose another from the same list. */
export async function releaseUnpaidBooking(bookingId: string): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { data, error } = await supabase.rpc("release_unpaid_booking", { p_booking_id: bookingId })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  redirect(`/account/requests/${data}`)
}

// ---------------------------------------------------------------------------
// Problems during care
// ---------------------------------------------------------------------------
/** The family side's incident or emergency button: opens an issue and alerts admins and the emergency contact. */
export async function familyAlert(
  bookingId: string,
  kind: "incident" | "emergency",
  description: string,
): Promise<{ ok: true; result: AlertResult } | ActionResult> {
  if (!uuid.safeParse(bookingId).success || !["incident", "emergency"].includes(kind)) return SAVE_FAILED
  const { supabase } = await getFamily()
  const res = await raiseAlert(supabase, { bookingId, kind, description: description.slice(0, 2000), lat: null, lng: null })
  if (!res.ok) return res.field === "description" ? { ok: false, fieldErrors: { description: res.message } } : { ok: false, message: res.message }
  refresh()
  return res
}

// ---------------------------------------------------------------------------
// After the care
// ---------------------------------------------------------------------------
export async function confirmCompletion(bookingId: string): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("confirm_completion", { p_booking_id: bookingId })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  return { ok: true }
}

const issueSchema = z.object({
  type: z.enum(["complaint", "dispute"]),
  description: z.string().trim().min(10, "Tell us what went wrong").max(2000),
  amount: z.string().trim().max(20),
})

/** A complaint, or a dispute over part of the care price (in naira; the database works in kobo). */
export async function raiseFamilyIssue(bookingId: string, input: z.input<typeof issueSchema>): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success) return SAVE_FAILED
  const parsed = issueSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) }
  const v = parsed.data
  let kobo = 0
  if (v.type === "dispute") {
    const parsed = nairaToKobo(v.amount)
    if (parsed === null) return { ok: false, fieldErrors: { amount: "Enter the amount in naira, for example 2000" } }
    kobo = parsed
  }
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("raise_family_issue", {
    p_booking_id: bookingId,
    p_type: v.type,
    p_description: v.description,
    p_disputed_kobo: kobo,
  })
  if (error) {
    if (error.code !== "P0001") return SAVE_FAILED
    const field = error.hint === "amount" ? "amount" : error.hint === "description" ? "description" : null
    return field ? { ok: false, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
  }
  refresh()
  return { ok: true }
}

export async function submitReview(bookingId: string, rating: number, comment: string): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success || !Number.isInteger(rating)) return { ok: false, fieldErrors: { rating: "Choose 1 to 5 stars" } }
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("submit_review", { p_booking_id: bookingId, p_rating: rating, p_comment: comment.slice(0, 1000) })
  if (error) {
    if (error.code !== "P0001") return SAVE_FAILED
    return error.hint === "rating" ? { ok: false, fieldErrors: { rating: error.message } } : { ok: false, message: error.message }
  }
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Custom quotes
// ---------------------------------------------------------------------------
export async function acceptQuote(quoteId: string, recipientId: string, termsAccepted: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(quoteId).success) return SAVE_FAILED
  if (!uuid.safeParse(recipientId).success) return { ok: false, fieldErrors: { recipientId: "Choose who the care is for" } }
  if (!termsAccepted) return { ok: false, fieldErrors: { terms: "Tick the box to agree to the terms" } }
  const { supabase } = await getFamily()
  const { data, error } = await supabase.rpc("accept_quote", { p_quote_id: quoteId, p_recipient_id: recipientId, p_terms_accepted: true })
  if (error || !data) {
    if (error?.code === "P0001") {
      const field = error.hint === "terms" ? "terms" : error.hint && ["consent", "area", "recipient", "passport"].includes(error.hint) ? "recipientId" : undefined
      return field ? { ok: false, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
    }
    if (error?.code === "42501") return { ok: false, fieldErrors: { recipientId: "Choose who the care is for" } }
    if (error?.code === "P0002") return { ok: false, message: "We could not find this quote. Check you signed in with the email it was sent to." }
    return SAVE_FAILED
  }
  refresh()
  redirect(`/account/requests/${data}?sent=1`)
}

export async function declineQuote(quoteId: string, reason: string): Promise<ActionResult> {
  if (!uuid.safeParse(quoteId).success) return SAVE_FAILED
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("decline_quote", { p_quote_id: quoteId, p_reason: reason.slice(0, 500) })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  return { ok: true, message: "Thank you. We have told the team. Contact us if you would like a different quote." }
}

// ---------------------------------------------------------------------------
// Questions from our team about a request
// ---------------------------------------------------------------------------
export async function answerQuestion(questionId: string, answer: string): Promise<ActionResult> {
  if (!uuid.safeParse(questionId).success) return SAVE_FAILED
  const text = answer.trim()
  if (text.length < 2) return { ok: false, fieldErrors: { answer: "Write your answer" } }
  if (text.length > 2000) return { ok: false, fieldErrors: { answer: "Keep your answer under 2,000 characters" } }
  const { supabase } = await getFamily()
  const { error } = await supabase.rpc("answer_request_question", { p_question_id: questionId, p_answer: text })
  if (error) return { ok: false, message: error.code === "P0001" ? error.message : SAVE_FAILED.message }
  refresh()
  return { ok: true, message: "Thank you. Our team has your answer." }
}
