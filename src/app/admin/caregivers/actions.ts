"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { requireArea } from "@/lib/auth/session"
import { CHECKLIST_LABEL, type Stage } from "@/lib/admin/pipeline"
import { evaluate, sheetSchema, summarise, type Sheet } from "@/lib/admin/assessment"
import type { ActionResult } from "@/lib/validation/auth"

// Every action runs as the signed-in coordinator (two-step sign-in), through the access rules,
// so the audit log records who did it.
async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  return createClient()
}

const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function refresh(caregiverId: string) {
  kickOutbox() // send what this change queued
  revalidatePath(`/admin/caregivers/${caregiverId}`)
  revalidatePath("/admin/caregivers")
  revalidatePath("/admin")
}

const uuid = z.uuid()
const note = z.string().trim().max(1000)

export async function moveStage(input: { caregiverId: string; to: Stage; note: string }): Promise<ActionResult> {
  const parsed = z
    .object({
      caregiverId: uuid,
      to: z.enum(["applied", "checks", "interview", "approved", "suspended", "rejected"]),
      note,
    })
    .safeParse(input)
  if (!parsed.success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("move_caregiver_stage", {
    p_caregiver_id: parsed.data.caregiverId,
    p_to: parsed.data.to,
    p_note: parsed.data.note,
  })
  if (error) {
    if (error.hint === "note") return { ok: false, fieldErrors: { note: "Write the reason. The caregiver's record keeps it." } }
    if (error.hint === "checklist") {
      const items = error.message.replace(/^.*?:\s*/, "").split(", ")
      return { ok: false, message: `Finish the checklist first: ${items.map((i) => CHECKLIST_LABEL[i] ?? i).join("; ")}.` }
    }
    return { ok: false, message: error.message }
  }
  refresh(parsed.data.caregiverId)
  return { ok: true }
}

export async function recordCheck(input: {
  caregiverId: string
  checkType: string
  result: string
  providerRef: string
  notes: string
}): Promise<ActionResult> {
  const parsed = z
    .object({
      caregiverId: uuid,
      checkType: z.enum(["id", "address", "guarantor", "reference", "interview", "practical"]),
      result: z.enum(["pending", "passed", "failed"]),
      // A pass/fail reference from the provider, never a full ID number.
      providerRef: z.string().trim().max(120),
      notes: note,
    })
    .safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose the check and its result." }
  const supabase = await staff()
  const { error } = await supabase.from("caregiver_checks").insert({
    caregiver_id: parsed.data.caregiverId,
    check_type: parsed.data.checkType,
    result: parsed.data.result,
    provider_ref: parsed.data.providerRef || null,
    notes: parsed.data.notes,
  })
  if (error) return FAILED
  refresh(parsed.data.caregiverId)
  return { ok: true }
}

export async function reviewDocument(input: {
  caregiverId: string
  documentId: string
  status: "verified" | "rejected" | "uploaded"
  note: string
  expiresOn: string
}): Promise<ActionResult> {
  const parsed = z
    .object({
      caregiverId: uuid,
      documentId: uuid,
      status: z.enum(["verified", "rejected", "uploaded"]),
      note,
      expiresOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
    })
    .safeParse(input)
  if (!parsed.success) return FAILED
  if (parsed.data.status === "rejected" && !parsed.data.note) {
    return { ok: false, fieldErrors: { note: "Say why, so the caregiver knows what to upload instead." } }
  }
  const supabase = await staff()
  const { error } = await supabase
    .from("caregiver_documents")
    .update({ status: parsed.data.status, review_note: parsed.data.note, expires_on: parsed.data.expiresOn || null })
    .eq("id", parsed.data.documentId)
    .eq("caregiver_id", parsed.data.caregiverId)
  if (error) return FAILED
  refresh(parsed.data.caregiverId)
  return { ok: true }
}

export async function decideService(input: {
  caregiverId: string
  serviceId: string
  status: "approved" | "rejected" | "pending"
  note: string
}): Promise<ActionResult> {
  const parsed = z
    .object({ caregiverId: uuid, serviceId: uuid, status: z.enum(["approved", "rejected", "pending"]), note })
    .safeParse(input)
  if (!parsed.success) return FAILED
  const supabase = await staff()
  const { error } = await supabase
    .from("caregiver_services")
    .update({ status: parsed.data.status, notes: parsed.data.note })
    .eq("id", parsed.data.serviceId)
    .eq("caregiver_id", parsed.data.caregiverId)
  if (error) return FAILED
  refresh(parsed.data.caregiverId)
  return { ok: true }
}

// What the referee said goes in a reference check (staff only), not on the reference row,
// which the caregiver can read.
export async function setReferenceCalled(input: { caregiverId: string; referenceId: string; called: boolean }): Promise<ActionResult> {
  const parsed = z.object({ caregiverId: uuid, referenceId: uuid, called: z.boolean() }).safeParse(input)
  if (!parsed.success) return FAILED
  const supabase = await staff()
  const { error } = await supabase
    .from("caregiver_references")
    .update({ contacted_at: parsed.data.called ? new Date().toISOString() : null })
    .eq("id", parsed.data.referenceId)
    .eq("caregiver_id", parsed.data.caregiverId)
  if (error) return FAILED
  refresh(parsed.data.caregiverId)
  return { ok: true }
}

/** A 10-minute link to an applicant's document or photo, for staff. */
export async function staffFileLink(input: { bucket: "caregiver-documents" | "caregiver-photos"; path: string }) {
  const supabase = await staff()
  const { data } = await supabase.storage.from(input.bucket).createSignedUrl(input.path, 600)
  return { url: data?.signedUrl ?? null }
}


/**
 * Approves an applicant in one step: the ticked services are approved and the rest marked not
 * approved, then the applicant moves through Checks and Interview to Approved. Each move goes
 * through move_caregiver_stage, so the database still checks the whole checklist.
 */
export async function approveCaregiver(input: { caregiverId: string; approve: string[] }): Promise<ActionResult> {
  const parsed = z.object({ caregiverId: uuid, approve: z.array(uuid).max(50) }).safeParse(input)
  if (!parsed.success) return FAILED
  const { caregiverId, approve } = parsed.data
  if (!approve.length) return { ok: false, message: "Tick at least one service to approve." }
  const supabase = await staff()
  const { data: cg } = await supabase.from("caregivers").select("status").eq("id", caregiverId).maybeSingle()
  if (!cg) return FAILED
  const path: Record<string, Stage[]> = { applied: ["checks", "interview", "approved"], checks: ["interview", "approved"], interview: ["approved"], suspended: ["approved"] }
  const moves = path[cg.status]
  if (!moves) return { ok: false, message: "This caregiver can't be approved from here." }

  const { data: services } = await supabase.from("caregiver_services").select("id, status").eq("caregiver_id", caregiverId)
  for (const s of services ?? []) {
    const next = approve.includes(s.id) ? "approved" : "rejected"
    if (next === s.status) continue
    const { error } = await supabase.from("caregiver_services").update({ status: next }).eq("id", s.id).eq("caregiver_id", caregiverId)
    if (error) return FAILED
  }

  for (const to of moves) {
    const { error } = await supabase.rpc("move_caregiver_stage", { p_caregiver_id: caregiverId, p_to: to, p_note: "" })
    if (error) {
      refresh(caregiverId)
      if (error.hint === "checklist") {
        const items = error.message.replace(/^.*?:\s*/, "").split(", ")
        return { ok: false, message: `Finish the checklist first: ${items.map((i) => CHECKLIST_LABEL[i] ?? i).join("; ")}.` }
      }
      return { ok: false, message: error.message }
    }
  }
  refresh(caregiverId)
  return { ok: true }
}

/**
 * Records an interview or practical assessment from its scoring sheet. A pass is only accepted
 * when the sheet supports it (see evaluate); a fail the sheet doesn't explain needs a note, for
 * example when the applicant didn't attend.
 */
export async function recordAssessment(input: { caregiverId: string; sheet: Sheet; result: "passed" | "failed"; notes: string }): Promise<ActionResult> {
  const parsed = z.object({ caregiverId: uuid, sheet: sheetSchema, result: z.enum(["passed", "failed"]), notes: note }).safeParse(input)
  if (!parsed.success) return { ok: false, message: "The scoring sheet didn't save. Refresh the page and try again." }
  const { caregiverId, sheet, result, notes } = parsed.data
  const supabase = await staff()
  const { data: services } = await supabase.from("caregiver_services").select("service_code").eq("caregiver_id", caregiverId)
  const theirs = new Set((services ?? []).map((s) => s.service_code))
  if (sheet.services.some((s) => !theirs.has(s))) return FAILED
  const e = evaluate(sheet)
  if (result === "passed" && e.outcome !== "pass") {
    return { ok: false, message: e.outcome === "incomplete" ? `Score every item first (${e.scored} of ${e.total} done).` : "The scores don't support a pass. Record it as failed, with a note." }
  }
  if (result === "failed" && e.outcome !== "fail" && !notes) return { ok: false, fieldErrors: { notes: "Say why it failed, for the record." } }
  const { error } = await supabase.from("caregiver_checks").insert({
    caregiver_id: caregiverId,
    check_type: sheet.kind,
    result,
    notes: [summarise(sheet, e), notes && `Notes: ${notes}`].filter(Boolean).join(" ").slice(0, 1000),
    scores: { ...sheet, outcome: e.outcome },
  })
  if (error) return FAILED
  refresh(caregiverId)
  return { ok: true }
}

// Interview bookings. Times are entered and shown in Lagos time (UTC+1 all year).
const lagosInput = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
const bookingSchema = z
  .object({
    caregiverId: uuid,
    startsAt: lagosInput,
    mode: z.enum(["in_person", "video"]),
    place: z.string().trim().min(3).max(300),
    details: z.string().trim().max(1000),
  })
  .refine((b) => b.mode === "in_person" || /^https:\/\/\S+$/.test(b.place), { path: ["place"], message: "Paste the full video call link, starting with https://" })

export async function scheduleInterview(input: { caregiverId: string; startsAt: string; mode: string; place: string; details: string }): Promise<ActionResult> {
  const parsed = bookingSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = String(issue?.path[0] ?? "")
    if (field === "place") return { ok: false, fieldErrors: { place: issue.message.startsWith("Paste") ? issue.message : "Add the address or the video call link." } }
    if (field === "startsAt") return { ok: false, fieldErrors: { startsAt: "Choose a date and time." } }
    return FAILED
  }
  const { caregiverId, mode, place, details } = parsed.data
  const startsAt = new Date(`${parsed.data.startsAt}:00+01:00`)
  const now = Date.now()
  if (startsAt.getTime() < now + 30 * 60_000) return { ok: false, fieldErrors: { startsAt: "Choose a time at least 30 minutes from now." } }
  if (startsAt.getTime() > now + 90 * 86_400_000) return { ok: false, fieldErrors: { startsAt: "Choose a time within the next 90 days." } }
  const supabase = await staff()
  const { data: cg } = await supabase.from("caregivers").select("status, application_submitted_at").eq("id", caregiverId).maybeSingle()
  if (!cg?.application_submitted_at || !["applied", "checks", "interview"].includes(cg.status)) return { ok: false, message: "Interviews can only be booked for applications waiting for review." }
  const row = { starts_at: startsAt.toISOString(), mode, place, details }
  const { data: current } = await supabase.from("caregiver_interviews").select("id").eq("caregiver_id", caregiverId).eq("status", "scheduled").maybeSingle()
  const { error } = current
    ? await supabase.from("caregiver_interviews").update(row).eq("id", current.id)
    : await supabase.from("caregiver_interviews").insert({ ...row, caregiver_id: caregiverId })
  if (error) return FAILED
  refresh(caregiverId)
  return { ok: true }
}

export async function cancelInterview(input: { caregiverId: string; interviewId: string }): Promise<ActionResult> {
  const parsed = z.object({ caregiverId: uuid, interviewId: uuid }).safeParse(input)
  if (!parsed.success) return FAILED
  const supabase = await staff()
  const { error } = await supabase
    .from("caregiver_interviews")
    .update({ status: "cancelled" })
    .eq("id", parsed.data.interviewId)
    .eq("caregiver_id", parsed.data.caregiverId)
    .eq("status", "scheduled")
  if (error) return FAILED
  refresh(parsed.data.caregiverId)
  return { ok: true }
}
