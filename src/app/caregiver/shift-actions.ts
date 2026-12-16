"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { raiseAlert, type AlertResult } from "@/lib/notify/shift"
import type { ActionResult } from "@/lib/validation/auth"

// Shift day, as the signed-in caregiver. The database decides what is allowed and when.
const FAILED: ActionResult = { ok: false, message: "That did not go through. Check your connection and try again." }
const uuid = z.uuid()
const coord = z.number().finite().min(-180).max(180).nullable()

function fail(error: { code?: string; message: string; hint?: string | null }): ActionResult {
  if (error.code === "P0001") return error.hint === "reason" ? { ok: false, fieldErrors: { reason: error.message } } : { ok: false, message: error.message }
  if (error.code === "P0002") return { ok: false, message: "We could not find that. Refresh the page." }
  return FAILED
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

export async function checkOut(visitId: string, lat: number | null, lng: number | null, note: string): Promise<ActionResult> {
  if (!uuid.safeParse(visitId).success || !coord.safeParse(lat).success || !coord.safeParse(lng).success) return FAILED
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("check_out", { p_visit_id: visitId, p_lat: lat as number, p_lng: lng as number, p_note: note.slice(0, 2000) })
  if (error) return fail(error)
  refresh()
  return { ok: true }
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
