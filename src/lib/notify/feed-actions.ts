"use server"

import { z } from "zod"
import { createClient } from "@/lib/supabase/server"

/** Marks some (or, with no ids, all) of the signed-in person's notifications read. */
export async function markNotificationsRead(ids?: string[]): Promise<{ ok: boolean }> {
  const parsed = z.array(z.uuid()).max(200).optional().safeParse(ids)
  if (!parsed.success) return { ok: false }
  const db = await createClient()
  let q = db.from("app_notifications").update({ read_at: new Date().toISOString() }).is("read_at", null)
  if (parsed.data) {
    if (!parsed.data.length) return { ok: true }
    q = q.in("id", parsed.data)
  }
  const { error } = await q
  return { ok: !error }
}
