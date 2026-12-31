"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { PLACEMENT_STATUSES } from "@/lib/admin/placements"
import { requireArea } from "@/lib/auth/session"
import { isPlacementFeeKind } from "@/lib/placement-fee"
import { kickOutbox } from "@/lib/notify/outbox"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Coordinators and admins (two-step sign-in). Row level security lets staff alone read and update
// enquiries; the status history and the audit log write themselves.
async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  return createClient()
}

const uuid = z.uuid()
const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function refresh(id: string) {
  revalidatePath("/admin/placements")
  revalidatePath(`/admin/placements/${id}`)
}

export async function setPlacementStatus(id: string, input: { status: string; note: string; closedReason: string }): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const status = PLACEMENT_STATUSES.find((s) => s === input.status)
  if (!status) return { ok: false, fieldErrors: { status: "Choose a status" } }
  if (input.note.length > 1000) return { ok: false, fieldErrors: { note: "Keep the note under 1,000 characters" } }
  if (status === "closed" && input.closedReason.trim().length < 3) return { ok: false, fieldErrors: { closedReason: "Say why it did not go ahead" } }
  if (input.closedReason.length > 500) return { ok: false, fieldErrors: { closedReason: "Keep it under 500 characters" } }
  const supabase = await staff()
  const { error } = await supabase.rpc("set_placement_status", {
    p_enquiry_id: id,
    p_status: status,
    p_note: input.note.trim(),
    p_closed_reason: input.closedReason.trim(),
  })
  if (error) {
    if (error.code !== "P0001") return FAILED
    return error.hint === "closed_reason" ? { ok: false, fieldErrors: { closedReason: error.message } } : { ok: false, message: error.message }
  }
  refresh(id)
  return { ok: true, message: "Status changed." }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function savePlacementDetails(
  id: string,
  input: { ownerId: string; startOn: string; followUpUntil: string; staffNote: string },
): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const errors: Record<string, string> = {}
  if (input.ownerId && !uuid.safeParse(input.ownerId).success) errors.ownerId = "Choose a team member"
  if (input.startOn && !DATE.test(input.startOn)) errors.startOn = "Choose a date"
  if (input.followUpUntil && !DATE.test(input.followUpUntil)) errors.followUpUntil = "Choose a date"
  if (input.startOn && input.followUpUntil && input.followUpUntil < input.startOn) errors.followUpUntil = "Follow-up ends after the start date"
  if (input.staffNote.length > 4000) errors.staffNote = "Keep the note under 4,000 characters"
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }
  const supabase = await staff()
  const { data, error } = await supabase
    .from("placement_enquiries")
    .update({
      owner_id: input.ownerId || null,
      start_on: input.startOn || null,
      follow_up_until: input.followUpUntil || null,
      staff_note: input.staffNote.trim(),
    })
    .eq("id", id)
    .select("id")
  if (error || !data?.length) return FAILED
  refresh(id)
  return { ok: true, message: "Saved." }
}

/**
 * Once the family has chosen a caregiver: sets the fee from the fixed amounts (the database works it
 * out) and emails the family a link to pay. Asking again sends a new link; the old one stops working.
 */
export async function requestPlacementPayment(
  id: string,
  input: { kind: string; urgent: boolean; caregivers: number; startOn: string },
): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const errors: Record<string, string> = {}
  if (!isPlacementFeeKind(input.kind)) errors.kind = "Choose the kind of placement"
  if (!Number.isInteger(input.caregivers) || input.caregivers < 1 || input.caregivers > 50) errors.caregivers = "Between 1 and 50"
  if (!DATE.test(input.startOn)) errors.startOn = "Choose the start date"
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors }
  const supabase = await staff()
  const { error } = await supabase.rpc("request_placement_payment", {
    p_enquiry_id: id,
    p_fee_kind: input.kind,
    p_urgent: input.urgent,
    p_caregivers: input.caregivers,
    p_start_on: input.startOn,
  })
  if (error) {
    if (error.code !== "P0001") return FAILED
    const field = { start_on: "startOn", caregivers: "caregivers", fee_kind: "kind" }[error.hint ?? ""]
    return field ? { ok: false, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
  }
  kickOutbox()
  refresh(id)
  return { ok: true, message: "Payment link sent to the family by email." }
}
