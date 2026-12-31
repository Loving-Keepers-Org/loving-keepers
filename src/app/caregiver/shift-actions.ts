"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { fileIncident, raiseAlert, type AlertResult } from "@/lib/notify/shift"
import { incidentSchema, visitLogSchema, type IncidentInput, type VisitLogInput } from "@/lib/validation/visit-log"
import { fieldErrorsFrom, type ActionResult } from "@/lib/validation/auth"

// Shift day, as the signed-in caregiver. The database decides what is allowed and when.
const FAILED: ActionResult = { ok: false, message: "That did not go through. Check your connection and try again." }
const uuid = z.uuid()
const coord = z.number().finite().min(-180).max(180).nullable()

function fail(error: { code?: string; message: string; hint?: string | null }): ActionResult {
  if (error.code === "P0001") return error.hint === "reason" ? { ok: false, fieldErrors: { reason: error.message } } : { ok: false, message: error.message }
  if (error.code === "P0002") return { ok: false, message: "We could not find that. Refresh the page." }
  return FAILED
}

// The database names the field in its hint, using the form's field names.
function fieldOrFail(error: { code?: string; message: string; hint?: string | null }): ActionResult {
  if (error.code === "P0001" && error.hint && !["done", "log"].includes(error.hint)) return { ok: false, fieldErrors: { [error.hint]: error.message } }
  return fail(error)
}

function refresh() {
  kickOutbox() // send what this change queued
  revalidatePath("/caregiver", "layout")
}

export async function answerOffer(offerId: string, accept: boolean, reason: string): Promise<ActionResult> {
  if (!uuid.safeParse(offerId).success) return FAILED
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("respond_to_offer", { p_offer_id: offerId, p_accept: accept, p_reason: reason.slice(0, 500) })
  if (error) return fail(error)
  refresh()
  return { ok: true }
}

export async function checkIn(bookingId: string, slotStart: string, lat: number | null, lng: number | null): Promise<ActionResult> {
  if (!uuid.safeParse(bookingId).success || !z.iso.datetime({ offset: true }).safeParse(slotStart).success) return FAILED
  if (!coord.safeParse(lat).success || !coord.safeParse(lng).success) return FAILED
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("check_in", {
    p_booking_id: bookingId,
    p_slot_start: slotStart,
    p_lat: lat as number,
    p_lng: lng as number,
  })
  if (error) return fail(error)
  refresh()
  return { ok: true }
}

export async function checkOut(visitId: string, lat: number | null, lng: number | null, log: VisitLogInput): Promise<ActionResult> {
  if (!uuid.safeParse(visitId).success || !coord.safeParse(lat).success || !coord.safeParse(lng).success) return FAILED
  const parsed = visitLogSchema.safeParse(log)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), message: "Some answers are missing. Check the visit log." }
  const v = parsed.data
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("check_out_with_log", {
    p_visit_id: visitId,
    p_lat: lat as number,
    p_lng: lng as number,
    p_tasks: v.tasks,
    p_ate: v.ate,
    p_drank: v.drank,
    p_mood: v.mood,
    p_medicine: v.medicine,
    p_changed: v.changed,
    p_change_details: v.changeDetails,
    p_summary: v.summary,
    p_follow_up: v.followUp,
    p_had_incident: v.hadIncident,
  })
  if (error) return fieldOrFail(error)
  refresh()
  return { ok: true }
}

export async function reportIncident(
  bookingId: string,
  visitId: string | null,
  report: IncidentInput,
  lat: number | null,
  lng: number | null,
): Promise<{ ok: true; result: AlertResult } | ActionResult> {
  if (!uuid.safeParse(bookingId).success || (visitId !== null && !uuid.safeParse(visitId).success)) return FAILED
  if (!coord.safeParse(lat).success || !coord.safeParse(lng).success) return FAILED
  const parsed = incidentSchema.safeParse(report)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), message: "Some answers are missing. Check the report." }
  const { supabase } = await getMyCaregiver()
  const res = await fileIncident(supabase, { bookingId, visitId, report: parsed.data, lat, lng })
  if (!res.ok) return res.field && res.field !== "status" ? { ok: false, fieldErrors: { [res.field]: res.message } } : { ok: false, message: res.message }
  refresh()
  return res
}

export async function caregiverAlert(
  bookingId: string,
  kind: "incident" | "emergency",
  description: string,
  lat: number | null,
  lng: number | null,
): Promise<{ ok: true; result: AlertResult } | ActionResult> {
  if (!uuid.safeParse(bookingId).success || !["incident", "emergency"].includes(kind)) return FAILED
  if (!coord.safeParse(lat).success || !coord.safeParse(lng).success) return FAILED
  const { supabase } = await getMyCaregiver()
  const res = await raiseAlert(supabase, { bookingId, kind, description: description.slice(0, 2000), lat, lng })
  if (!res.ok) return res.field === "description" ? { ok: false, fieldErrors: { description: res.message } } : { ok: false, message: res.message }
  refresh()
  return res
}
