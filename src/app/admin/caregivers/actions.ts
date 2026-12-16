"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { requireArea } from "@/lib/auth/session"
import { CHECKLIST_LABEL, type Stage } from "@/lib/admin/pipeline"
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

