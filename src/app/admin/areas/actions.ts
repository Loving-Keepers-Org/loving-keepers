"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { kickOutbox } from "@/lib/notify/outbox"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

async function adminOnly() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
}

/**
 * Opens, pauses or lets an LGA open by itself again. Opening emails the families waiting there (the
 * database does it, the same as when an LGA opens by itself). Pausing stops new requests and keeps
 * it closed until an admin opens it or lets it open by itself. Row level security lets only admins
 * change areas; the audit log records it.
 */
export async function setAreaState(areaId: string, to: "open" | "pause" | "auto"): Promise<ActionResult> {
  if (!z.uuid().safeParse(areaId).success || !["open", "pause", "auto"].includes(to)) return FAILED
  await adminOnly()
  const supabase = await createClient()
  const change = to === "open" ? { active: true, auto_open: true } : to === "pause" ? { active: false, auto_open: false } : { auto_open: true }
  const { data, error } = await supabase.from("service_areas").update(change).eq("id", areaId).select("name, active")
  if (error || !data?.length) return FAILED
  kickOutbox()
  revalidatePath("/admin/areas")
  revalidatePath("/", "layout")
  const { name, active } = data[0]
  return {
    ok: true,
    message:
      to === "open"
        ? `${name} is open. Families waiting there are being emailed.`
        : to === "pause"
          ? `${name} is paused. It takes no new requests until you open it.`
          : active
            ? `${name} had enough caregivers and is now open.`
            : `${name} will open by itself once it has enough approved caregivers.`,
  }
}
