"use server"

import { revalidatePath } from "next/cache"
import { withinNigeriaBounds } from "@/lib/address/suggest"
import { getSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { kickOutbox } from "@/lib/notify/outbox"
import { normalisePhone } from "@/lib/phone"
import { fieldErrorsFrom } from "@/lib/validation/auth"
import { bookingDraftSchema, quoteArgsFromDraft, requestFromDraft, type BookingDraft } from "@/lib/validation/booking"
import { includesSpecialNeeds } from "@/lib/care-packages"

export type SendResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: "sign-in" | "setup" | "phone" | "role" | "inactive"; message: string }
  | { ok: false; reason: "invalid"; message?: string; fieldErrors?: Record<string, string> }

const FAILED: SendResult = { ok: false, reason: "invalid", message: "We could not send your request. Check your connection and try again." }

// Hints the database functions give, and the draft field each one is about.
const RPC_FIELD: Record<string, string> = {
  service: "serviceCode",
  package: "packageCode",
  hours: "hours",
  weekdays: "weekdays",
  start: "startDate",
  area: "areaId",
  basis: "basis",
  consent_by: "consentBy",
  contact_method: "contactMethod",
  care_needs: "careNeeds",
  passport: "communication",
}

/**
 * Sends a /book draft as the signed-in family: adds the person who needs care (or reuses them if
 * this account already has them at the same address), records consent, then creates the request.
 * Every step runs as the person, so row level security and the database checks apply.
 */
export async function sendBooking(input: BookingDraft): Promise<SendResult> {
  const session = await getSession()
  if (!session) return { ok: false, reason: "sign-in", message: "Create an account or log in to send your request." }
  const { profile } = session
  if (profile.status !== "active") return { ok: false, reason: "inactive", message: "This account is paused. Contact Loving Keepers to sort it out." }
  if (profile.setup_required) return { ok: false, reason: "setup", message: "Finish setting up your account first." }
  if (profile.role !== "family") {
    return { ok: false, reason: "role", message: "This account is for working with us, not booking care. Log in with a customer account." }
  }
  if (session.phoneCheckRequired && !profile.phone_verified) {
    return { ok: false, reason: "phone", message: "Confirm your mobile number first. Your request is saved on this device." }
  }

  const parsed = bookingDraftSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: "invalid", fieldErrors: fieldErrorsFrom(parsed.error) }
  const d = parsed.data
  const supabase = await createClient()

  // The person who needs care: reuse a match (for example a retry after a failed send) rather than
  // add them twice.
  const { data: existing } = await supabase
    .from("care_recipients")
    .select("id, consent_recorded_at")
    .eq("family_profile_id", profile.id)
    .is("archived_at", null)
    .ilike("name", d.name.replace(/[\\%_]/g, (c) => `\\${c}`))
    .eq("address", d.address)
    .limit(1)
    .maybeSingle()
  let recipientId = existing?.id
  if (!recipientId) {
    const { data, error } = await supabase
      .from("care_recipients")
      .insert({
        family_profile_id: profile.id,
        name: d.name,
        age_band: d.ageBand,
        gender: d.gender || null,
        address: d.address,
        area_id: d.areaId,
        emergency_contact_name: d.emergencyContactName,
        emergency_contact_phone: normalisePhone(d.emergencyContactPhone) ?? d.emergencyContactPhone,
        // From a chosen address suggestion; helps admins find caregivers who live near.
        ...(withinNigeriaBounds(d.lat, d.lng) ? { lat: d.lat, lng: d.lng } : {}),
      })
      .select("id")
      .single()
    if (error || !data) return FAILED
    recipientId = data.id
  }

  if (!existing?.consent_recorded_at) {
    const { error } = await supabase.rpc("record_care_consent", { p_recipient_id: recipientId, p_basis: d.basis, p_consent_by: d.consentBy })
    if (error) return rpcError(error)
  }

  // Special-needs care: what they wrote about communication and routines goes into the person's
  // Support Passport, which admins and the matched caregiver read. Fields already filled in
  // (from the family portal) are kept unless something new was written.
  if (includesSpecialNeeds(d.serviceCode) && (d.communication || d.routines)) {
    const { data: passport } = await supabase.from("support_passports").select("communication, routines").eq("care_recipient_id", recipientId).maybeSingle()
    const { error } = await supabase.from("support_passports").upsert(
      {
        care_recipient_id: recipientId,
        communication: d.communication || passport?.communication || "",
        routines: d.routines || passport?.routines || "",
      },
      { onConflict: "care_recipient_id" },
    )
    if (error) return FAILED
  }

  const req = requestFromDraft(d, recipientId)
  const args = quoteArgsFromDraft(req)
  const { data: requestId, error } = await supabase.rpc("create_booking_request", {
    p_recipient_id: recipientId,
    p_service_code: args.p_service_code,
    p_package_code: args.p_package_code,
    p_start_date: req.startDate,
    p_start_time: req.startTime,
    p_hours: args.p_hours,
    p_weekdays: args.p_weekdays,
    p_duties: req.duties,
    p_notes: req.notes,
    p_contact_method: d.contactMethod,
    p_care_needs: d.careNeeds,
    p_terms_accepted: d.confirm === true,
  })
  if (error || !requestId) return error ? rpcError(error) : FAILED

  kickOutbox()
  revalidatePath("/account", "layout")
  return { ok: true, requestId }
}

function rpcError(error: { code?: string; message: string; hint?: string | null }): SendResult {
  if (error.code !== "P0001") return FAILED
  const field = error.hint ? RPC_FIELD[error.hint] : undefined
  return field ? { ok: false, reason: "invalid", fieldErrors: { [field]: error.message } } : { ok: false, reason: "invalid", message: error.message }
}

export type Availability = {
  free: number
  /** The team reviews this care first, so the count is a guide rather than the list the family will see. */
  review: boolean
  /** When nobody is free: the nearest start times (same day first, then the same time on later days). */
  alternatives: { date: string; time: string; free: number }[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const UUID = /^[0-9a-f-]{36}$/i

/**
 * How many caregivers are free for a draft, before it is sent. Works without an account; the
 * database only returns counts and nearby times, never who. Null when the draft is not far enough
 * along to check, or the check fails (the flow then just says nothing).
 */
export async function checkAvailability(input: {
  serviceCode: string
  packageCode: string
  areaId: string
  lat: number | null
  lng: number | null
  ageBand: string
  startDate: string
  startTime: string
  weekdays: number[]
}): Promise<Availability | null> {
  if (!input.serviceCode || !input.packageCode || !UUID.test(input.areaId) || !DATE.test(input.startDate) || !TIME.test(input.startTime)) return null
  const located = input.lat !== null && input.lng !== null && withinNigeriaBounds(input.lat, input.lng)
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("caregiver_availability", {
    p_service_code: input.serviceCode,
    p_package_code: input.packageCode,
    p_area_id: input.areaId,
    p_lat: located ? input.lat! : (null as unknown as number),
    p_lng: located ? input.lng! : (null as unknown as number),
    p_age_band: input.ageBand,
    p_start_date: input.startDate,
    p_start_time: input.startTime,
    p_weekdays: input.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  })
  if (error || !data || typeof data !== "object") return null
  const d = data as { free?: unknown; review?: unknown; alternatives?: unknown }
  return {
    free: Number(d.free) || 0,
    review: d.review === true,
    alternatives: Array.isArray(d.alternatives)
      ? d.alternatives
          .filter((a): a is { date: string; time: string; free: number } => !!a && typeof a === "object" && DATE.test(String(a.date)) && TIME.test(String(a.time)))
          .map((a) => ({ date: String(a.date), time: String(a.time), free: Number(a.free) || 0 }))
      : [],
  }
}
