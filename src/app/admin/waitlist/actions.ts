"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Working through the caregiver waitlist. Runs as the signed-in coordinator or admin; row level
// security lets only staff change rows, and the database records who changed them.

const update = z.object({
  id: z.uuid(),
  status: z.enum(["new", "contacted", "invited", "not_suitable"]),
  staffNote: z.string().trim().max(2000, { error: "Keep notes under 2,000 characters" }),
})

export async function updateWaitlistEntry(input: z.infer<typeof update>): Promise<ActionResult> {
  const parsed = update.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details." }
  const access = await requireArea("admin")
  if (!access.allowed) return { ok: false, message: "Staff only." }
  const supabase = await createClient()
  const { error } = await supabase
    .from("caregiver_waitlist")
    .update({ status: parsed.data.status, staff_note: parsed.data.staffNote || null })
    .eq("id", parsed.data.id)
  if (error) return { ok: false, message: "That did not save. Refresh the page and try again." }
  revalidatePath("/admin/waitlist")
  return { ok: true }
}
