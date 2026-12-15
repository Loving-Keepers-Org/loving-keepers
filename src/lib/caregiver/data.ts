import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/auth/session"
import { lagosToday } from "@/lib/validation/caregiver"

/** The signed-in caregiver's own record (through RLS). Anyone else is sent to their dashboard. */
export const getMyCaregiver = cache(async () => {
  const session = await getSession()
  if (!session || session.profile.role !== "caregiver") redirect("/dashboard")
  const supabase = await createClient()
  const { data: caregiver } = await supabase
    .from("caregivers")
    .select("*")
    .eq("profile_id", session.profile.id)
    .single()
  if (!caregiver) redirect("/dashboard")
  return { session, caregiver, supabase }
})

export type MyCaregiver = Awaited<ReturnType<typeof getMyCaregiver>>

/** What is still missing from the application, as worked out by the database. */
export const getMissing = cache(async (): Promise<string[]> => {
  const { supabase } = await getMyCaregiver()
  const { data } = await supabase.rpc("caregiver_application_missing")
  return data ?? []
})

/** A public setting's value (rate card, versions, limits). */
export async function getSetting<T>(key: string): Promise<T | null> {
  const supabase = await createClient()
  const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle()
  return (data?.value as T) ?? null
}

/** Signed links to private files expire within 10 minutes (PRD rule 6). */
export const SIGNED_URL_SECONDS = 600

export async function signedUrl(bucket: "caregiver-documents" | "caregiver-photos", path: string | null) {
  if (!path) return null
  const supabase = await createClient()
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS)
  return data?.signedUrl ?? null
}

/** Weekly working times (Lagos time) and upcoming days off. */
export async function loadAvailability() {
  const { caregiver, supabase } = await getMyCaregiver()
  const [{ data: slots }, { data: blocks }] = await Promise.all([
    supabase.from("availability").select("weekday, start_time, end_time").eq("caregiver_id", caregiver.id).order("start_time"),
    supabase
      .from("availability_blocks")
      .select("id, starts_on, ends_on, reason")
      .eq("caregiver_id", caregiver.id)
      .gte("ends_on", lagosToday())
      .order("starts_on"),
  ])
  return {
    slots: (slots ?? []).map((s) => ({
      weekday: s.weekday,
      start: s.start_time.slice(0, 5),
      end: s.end_time.startsWith("24") ? "24:00" : s.end_time.slice(0, 5),
    })),
    blocks: blocks ?? [],
  }
}
