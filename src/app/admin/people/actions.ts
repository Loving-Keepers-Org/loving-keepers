"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Data requests under the Nigeria Data Protection Act. Admins only (checked here and in the database).
async function admin() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
  return createClient()
}

const FAILED: ActionResult = { ok: false, message: "That did not work. Refresh the page and try again." }

/** Everything held about the person, as JSON text for a download. The export is in the audit log. */
export async function exportPerson(profileId: string): Promise<ActionResult & { json?: string }> {
  if (!z.uuid().safeParse(profileId).success) return FAILED
  const supabase = await admin()
  const { data, error } = await supabase.rpc("export_person", { p_profile_id: profileId })
  if (error || !data) return error?.code === "P0002" ? { ok: false, message: error.message } : FAILED
  return { ok: true, json: JSON.stringify(data, null, 2) }
}

/**
 * Removes the person's details: the database clears names, contact details, addresses, notes and
 * documents' records (keeping booking and payment records for tax), then this deletes their files and
 * closes their sign-in account.
 */
export async function removePerson(input: { profileId: string; reason: string; confirm: string }): Promise<ActionResult> {
  if (!z.uuid().safeParse(input.profileId).success) return FAILED
  if (input.confirm.trim().toUpperCase() !== "REMOVE") return { ok: false, fieldErrors: { confirm: "Type REMOVE to confirm" } }
  const supabase = await admin()
  const { data, error } = await supabase.rpc("anonymise_person", { p_profile_id: input.profileId, p_reason: input.reason })
  if (error || !data?.length) {
    if (error?.code !== "P0001" && error?.code !== "P0002") return FAILED
    return error.hint === "reason" ? { ok: false, fieldErrors: { reason: error.message } } : { ok: false, message: error.message }
  }

  const problems: string[] = []
  const db = createAdminClient()
  for (const bucket of ["caregiver-documents", "caregiver-photos"]) {
    const paths = data.filter((r) => r.bucket === bucket && r.storage_path).map((r) => r.storage_path as string)
    if (!paths.length) continue
    const { error: rmError } = await db.storage.from(bucket).remove(paths)
    if (rmError) problems.push(`some files in ${bucket} could not be deleted`)
  }
  // Soft delete: Supabase removes the email, phone and password from the sign-in account but keeps its id,
  // which the kept booking records point to.
  const userId = data[0].user_id
  const { error: authError } = await db.auth.admin.deleteUser(userId, true)
  if (authError) problems.push("the sign-in account could not be closed")

  revalidatePath("/admin/people", "layout")
  revalidatePath("/admin/audit")
  return problems.length
    ? { ok: false, message: `Details removed, but ${problems.join(" and ")}. Try again or remove them in Supabase.` }
    : { ok: true, message: "Details removed and the sign-in account closed." }
}
