"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { RECEIPT_TYPES, entrySchema, type EntryInput } from "@/lib/finance/books"
import { nairaToKobo } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Finance changes. Each runs as the signed-in admin through the access rules and database
// functions, so the audit log records who did what. Coordinators can't use any of these.

const RECEIPTS = "finance-receipts"
const uuid = z.string().uuid()
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

async function admin() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
  return createClient()
}

function refresh() {
  revalidatePath("/admin/finance", "layout")
}

// Database messages meant for people (P0001) are shown as they are; anything else is generic.
const said = (e: { code?: string; message?: string } | null, fallback: string) => (e?.code === "P0001" || e?.code === "P0002" ? e.message! : fallback)

/** A one-time link the browser uploads a receipt to. */
export async function createReceiptUpload(input: { contentType: string; size: number }) {
  const ext = RECEIPT_TYPES[input.contentType]
  if (!ext) return { ok: false as const, message: "Use a PDF, JPG, PNG or WebP file." }
  if (input.size > 10 * 1024 * 1024) return { ok: false as const, message: "The file must be under 10 MB." }
  const db = await admin()
  const path = `${randomUUID()}/${randomUUID()}.${ext}`
  const { data, error } = await db.storage.from(RECEIPTS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false as const, message: "We could not start the upload. Try again." }
  return { ok: true as const, path: data.path, token: data.token }
}

/** A 10-minute link to a receipt, for the in-app viewer. */
export async function receiptLink(input: { path: string }) {
  if (!/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/.test(input.path)) return { url: null }
  const db = await admin()
  const { data } = await db.storage.from(RECEIPTS).createSignedUrl(input.path, 600)
  return { url: data?.signedUrl ?? null }
}

export async function saveEntry(input: EntryInput & { id?: string | null }): Promise<ActionResult> {
  const parsed = entrySchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message
    return { ok: false, message: "Check the highlighted fields.", fieldErrors }
  }
  const v = parsed.data
  const kobo = nairaToKobo(v.amount)
  if (!kobo || kobo <= 0) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { amount: "Enter an amount in naira, such as 25,000" } }
  const db = await admin()
  if (input.id) {
    if (!uuid.safeParse(input.id).success) return { ok: false, message: "That entry was not found." }
    const { error } = await db.rpc("update_finance_entry", {
      p_id: input.id, p_occurred_on: v.occurred_on, p_category: v.category, p_description: v.description, p_counterparty: v.counterparty,
      p_amount_kobo: kobo, p_paid_via: v.paid_via, p_reference: v.reference,
      // No new receipt keeps the current one (the function coalesces).
      p_receipt_path: v.receipt_path as string,
    })
    if (error) return { ok: false, message: said(error, "The entry could not be saved. Try again.") }
  } else {
    const { error } = await db.from("finance_entries").insert({
      kind: v.kind, category: v.category, occurred_on: v.occurred_on, description: v.description, counterparty: v.counterparty,
      amount_kobo: kobo, paid_via: v.paid_via, reference: v.reference, receipt_path: v.receipt_path,
    })
    if (error) return { ok: false, message: said(error, "The entry could not be saved. Try again.") }
  }
  refresh()
  return { ok: true }
}

export async function voidEntry(input: { id: string; reason: string }): Promise<ActionResult> {
  if (!uuid.safeParse(input.id).success) return { ok: false, message: "That entry was not found." }
  const db = await admin()
  const { error } = await db.rpc("void_finance_entry", { p_id: input.id, p_reason: input.reason })
  if (error) return { ok: false, message: said(error, "The entry could not be voided. Try again.") }
  refresh()
  return { ok: true }
}

export async function closeMonth(input: { month: string; note: string }): Promise<ActionResult> {
  if (!month.safeParse(input.month).success) return { ok: false, message: "Choose a month." }
  const db = await admin()
  const { error } = await db.rpc("close_finance_month", { p_month: `${input.month}-01`, p_note: input.note.slice(0, 500) })
  if (error) return { ok: false, message: said(error, "The month could not be closed. Try again.") }
  refresh()
  return { ok: true }
}

export async function reopenMonth(input: { month: string; reason: string }): Promise<ActionResult> {
  if (!month.safeParse(input.month).success) return { ok: false, message: "Choose a month." }
  const db = await admin()
  const { error } = await db.rpc("reopen_finance_month", { p_month: `${input.month}-01`, p_reason: input.reason })
  if (error) return { ok: false, message: said(error, "The month could not be reopened. Try again.") }
  refresh()
  return { ok: true }
}
