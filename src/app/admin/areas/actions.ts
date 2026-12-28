"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { kickOutbox } from "@/lib/notify/outbox"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

async function adminOnly() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
}

/** Opens a recruiting area to families. Row level security lets only admins change areas; the audit log records it. */
export async function openArea(areaId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(areaId).success) return FAILED
  await adminOnly()
  const supabase = await createClient()
  const { data, error } = await supabase.from("service_areas").update({ active: true, recruiting: false }).eq("id", areaId).select("id")
  if (error || !data?.length) return FAILED
  revalidatePath("/admin/areas")
  revalidatePath("/admin/settings")
  revalidatePath("/", "layout")
  return { ok: true, message: "Open. Families can now book in this area." }
}

/**
 * Emails the chosen waiting families that an open area now covers them, once each, and marks them
 * notified. Only families still waiting in the area's state are emailed.
 */
export async function notifyFamilies(areaId: string, familyIds: string[]): Promise<ActionResult> {
  const ids = z.array(z.uuid()).min(1).max(500).safeParse(familyIds)
  if (!z.uuid().safeParse(areaId).success || !ids.success) return { ok: false, message: "Choose at least one family." }
  await adminOnly()
  const db = createAdminClient()
  const { data: area } = await db.from("service_areas").select("id, name, city, state, active").eq("id", areaId).maybeSingle()
  if (!area?.active) return { ok: false, message: "Open the area to families first." }
  const { data: families, error } = await db
    .from("care_waitlist")
    .select("id, full_name, email")
    .in("id", ids.data)
    .eq("status", "waiting")
    .eq("state", area.state ?? area.city)
  if (error) return FAILED
  if (!families?.length) return { ok: false, message: "None of those families is still waiting in this state." }

  const { error: sendError } = await db.from("notifications").insert(
    families.map((f) => ({
      profile_id: null,
      channel: "email" as const,
      template: "area_opened",
      payload: { to_first: f.full_name.split(/\s+/)[0], area: area.name },
      to_address: f.email,
      dedupe_key: `area_opened:${f.id}:${area.id}`,
    })),
  )
  if (sendError) return FAILED
  const { error: markError } = await db
    .from("care_waitlist")
    .update({ status: "notified", notified_area_id: area.id, notified_at: new Date().toISOString() })
    .in("id", families.map((f) => f.id))
  if (markError) return FAILED
  kickOutbox()
  revalidatePath("/admin/areas")
  return { ok: true, message: `Emailed ${families.length} ${families.length === 1 ? "family" : "families"}.` }
}
