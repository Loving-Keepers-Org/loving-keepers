"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { kickOutbox } from "@/lib/notify/outbox"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"
import { quoteProblems, quoteRow, quoteSchema, type QuoteInput } from "@/lib/validation/quote"

// Admins only (two-step sign-in). Row level security lets admins write drafts only;
// sending and withdrawing go through database functions that check the quote again, and the
// audit log records every change.
async function admin() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
  return { supabase: await createClient(), profileId: access.session.profile.id }
}

const uuid = z.uuid()
const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function refresh(id?: string) {
  revalidatePath("/admin/quotes")
  if (id) revalidatePath(`/admin/quotes/${id}`)
}

/** Field the database pointed at with its hint, for errors raised by send_quote. */
const HINT_FIELD: Record<string, string> = { expires_on: "expiresOn", start_date: "startDate", weekdays: "weekdays", service_code: "serviceCode" }

/** Saves a draft: a new one when id is null. Returns the quote's id. */
export async function saveQuote(id: string | null, input: QuoteInput): Promise<ActionResult & { id?: string }> {
  if (id !== null && !uuid.safeParse(id).success) return FAILED
  const parsed = quoteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Check the fields marked below.", fieldErrors: quoteProblems(input) }
  const row = quoteRow(parsed.data)
  const { supabase, profileId } = await admin()
  if (id === null) {
    const { data, error } = await supabase.from("quotes").insert({ ...row, created_by: profileId }).select("id").single()
    if (error || !data) return FAILED
    refresh()
    return { ok: true, id: data.id, message: "Draft saved." }
  }
  const { data, error } = await supabase.from("quotes").update(row).eq("id", id).select("id")
  if (error) return FAILED
  if (!data?.length) return { ok: false, message: "Only a draft can be changed. Withdraw this quote and write a new one." }
  refresh(id)
  return { ok: true, id, message: "Draft saved." }
}

export async function sendQuote(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const { supabase } = await admin()
  const { error } = await supabase.rpc("send_quote", { p_quote_id: id })
  if (error) {
    if (error.code !== "P0001") return FAILED
    const field = error.hint ? HINT_FIELD[error.hint] : undefined
    return field ? { ok: false, message: error.message, fieldErrors: { [field]: error.message } } : { ok: false, message: error.message }
  }
  kickOutbox()
  refresh(id)
  return { ok: true, message: "Sent. The family has been emailed a link to the quote." }
}

export async function withdrawQuote(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const { supabase } = await admin()
  const { error } = await supabase.rpc("withdraw_quote", { p_quote_id: id })
  if (error) return error.code === "P0001" ? { ok: false, message: error.message } : FAILED
  refresh(id)
  return { ok: true, message: "Withdrawn. The family can no longer accept it." }
}

export async function deleteDraft(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const { supabase } = await admin()
  const { data, error } = await supabase.from("quotes").delete().eq("id", id).select("id")
  if (error) return FAILED
  if (!data?.length) return { ok: false, message: "Only a draft can be deleted." }
  refresh()
  return { ok: true, message: "Draft deleted." }
}
