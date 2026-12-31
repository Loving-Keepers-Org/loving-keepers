"use server"

import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Every action runs as the signed-in coordinator (two-step sign-in); the database checks the
// rules again and writes the audit log.
async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  return createClient()
}

const uuid = z.uuid()
const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function refresh(requestId: string) {
  kickOutbox() // send what this change queued
  revalidatePath(`/admin/requests/${requestId}`)
  revalidatePath("/admin/requests")
  revalidatePath("/admin")
}

function fail(error: { code?: string; message: string; hint?: string | null }, field?: string): ActionResult {
  if (error.code !== "P0001") return FAILED
  return field ? { ok: false, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
}

export async function addToShortlist(requestId: string, caregiverId: string): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success || !uuid.safeParse(caregiverId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("add_to_shortlist", { p_request_id: requestId, p_caregiver_id: caregiverId })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true }
}

export async function removeFromShortlist(requestId: string, shortlistId: string): Promise<ActionResult> {
  if (!uuid.safeParse(shortlistId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("remove_from_shortlist", { p_shortlist_id: shortlistId })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true }
}

export async function confirmAvailability(requestId: string, shortlistId: string, confirmed: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(shortlistId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("confirm_shortlist_availability", { p_shortlist_id: shortlistId, p_confirmed: confirmed })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true }
}

export async function reviewRequest(requestId: string, input: { note: string }): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("review_booking_request", { p_request_id: requestId, p_note: input.note })
  if (error) return fail(error, error.hint === "note" ? "note" : undefined)
  refresh(requestId)
  return { ok: true }
}

export async function sendShortlist(requestId: string, shortlistIds: string[]): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success || !z.array(uuid).max(10).safeParse(shortlistIds).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("send_shortlist", { p_request_id: requestId, p_shortlist_ids: shortlistIds })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true, message: "Sent. The family can now choose." }
}

export async function markNoMatch(requestId: string, input: { reason: string }): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("mark_no_match", { p_request_id: requestId, p_reason: input.reason })
  if (error) return fail(error, error.hint === "reason" ? "reason" : undefined)
  refresh(requestId)
  return { ok: true }
}

export async function startReview(requestId: string): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success) return FAILED
  const supabase = await staff()
  const { error } = await supabase.rpc("start_request_review", { p_request_id: requestId })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true, message: "Marked as under review. The family can see this." }
}

export async function askFamily(requestId: string, question: string): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success) return FAILED
  const text = question.trim()
  if (text.length < 5) return { ok: false, fieldErrors: { question: "Write the question for the family" } }
  if (text.length > 1000) return { ok: false, fieldErrors: { question: "Keep the question under 1,000 characters" } }
  const supabase = await staff()
  const { error } = await supabase.rpc("ask_request_question", { p_request_id: requestId, p_question: text })
  if (error) return fail(error, error.hint === "question" ? "question" : undefined)
  refresh(requestId)
  return { ok: true, message: "Sent. The family has been emailed and texted." }
}

/** Records an answer the family gave another way, such as by phone. */
export async function recordAnswer(requestId: string, questionId: string, answer: string): Promise<ActionResult> {
  if (!uuid.safeParse(requestId).success || !uuid.safeParse(questionId).success) return FAILED
  const text = answer.trim()
  if (text.length < 2) return { ok: false, fieldErrors: { answer: "Write what the family told you" } }
  if (text.length > 2000) return { ok: false, fieldErrors: { answer: "Keep it under 2,000 characters" } }
  const supabase = await staff()
  const { error } = await supabase.rpc("answer_request_question", { p_question_id: questionId, p_answer: text })
  if (error) return fail(error)
  refresh(requestId)
  return { ok: true, message: "Answer recorded." }
}
