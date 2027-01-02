import "server-only"
import { getSession } from "@/lib/auth/session"
import { isStaff } from "@/lib/auth/roles"
import { createClient } from "@/lib/supabase/server"
import { toInApp, type Area, type InAppItem } from "./in-app"

// The signed-in person's bell, read through row level security (people only see their own).

export async function myArea(): Promise<Area | null> {
  const session = await getSession()
  if (!session || session.profile.status !== "active") return null
  const { role } = session.profile
  return isStaff(role) ? "admin" : role === "caregiver" ? "caregiver" : "family"
}

export async function unreadCount(): Promise<number> {
  const db = await createClient()
  const { count } = await db.from("app_notifications").select("id", { count: "exact", head: true }).is("read_at", null)
  return count ?? 0
}

export async function loadFeed(area: Area, limit = 20): Promise<InAppItem[]> {
  const db = await createClient()
  const { data } = await db.from("app_notifications").select("id, template, payload, read_at, created_at").order("created_at", { ascending: false }).limit(limit)
  return (data ?? []).flatMap((r) => toInApp(r, area) ?? [])
}
