"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { CUSTOM_CARE_STATUSES, type CustomCareStatus } from "@/lib/admin/custom-care"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Coordinators and admins (two-step sign-in). Row level security allows staff only; the audit log
// records every change.
async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  return createClient()
}

const uuid = z.uuid()
const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function refresh(id: string) {
  revalidatePath("/admin/custom-care")
  revalidatePath(`/admin/custom-care/${id}`)
}

export async function setCustomCareStatus(id: string, input: { status: string; closedReason: string }): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  if (!(CUSTOM_CARE_STATUSES as readonly string[]).includes(input.status)) return { ok: false, fieldErrors: { status: "Choose the new status" } }
  const status = input.status as CustomCareStatus
  const reason = input.closedReason.trim()
  if (status === "closed" && reason.length < 3) return { ok: false, fieldErrors: { closedReason: "Say why it did not go ahead" } }
  if (reason.length > 500) return { ok: false, fieldErrors: { closedReason: "Keep it under 500 characters" } }
  const supabase = await staff()
  const { data, error } = await supabase
    .from("custom_care_requests")
    .update({ status, ...(status === "closed" ? { closed_reason: reason } : {}) })
    .eq("id", id)
    .select("id")
  if (error || !data?.length) return FAILED
  refresh(id)
  return { ok: true, message: "Status changed." }
}

export async function saveCustomCareDetails(id: string, input: { ownerId: string; staffNote: string }): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  if (input.ownerId && !uuid.safeParse(input.ownerId).success) return { ok: false, fieldErrors: { ownerId: "Choose someone from the list" } }
  if (input.staffNote.length > 4000) return { ok: false, fieldErrors: { staffNote: "Keep the note under 4,000 characters" } }
  const supabase = await staff()
  const { data, error } = await supabase
    .from("custom_care_requests")
    .update({ owner_id: input.ownerId || null, staff_note: input.staffNote.trim() })
    .eq("id", id)
    .select("id")
  if (error || !data?.length) return FAILED
  refresh(id)
  return { ok: true, message: "Saved." }
}
