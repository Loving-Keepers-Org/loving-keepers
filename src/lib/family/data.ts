import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

/** The signed-in family account and a client that acts as them (row level security applies). */
export const getFamily = cache(async () => {
  const session = await getSession()
  if (!session) redirect("/log-in?next=/account")
  if (session.profile.role !== "family") redirect("/dashboard")
  const supabase = await createClient()
  return { session, profile: session.profile, supabase }
})

export async function getRecipients() {
  const { supabase, profile } = await getFamily()
  const { data } = await supabase
    .from("care_recipients")
    .select("id, name, age_band, area_id, consent_recorded_at, service_areas(name), support_passports(version, updated_at)")
    .eq("family_profile_id", profile.id)
    .is("archived_at", null)
    .order("created_at")
  return data ?? []
}

export async function getActiveAreas() {
  const { supabase } = await getFamily()
  const { data } = await supabase.from("service_areas").select("id, name").eq("active", true).order("name")
  return data ?? []
}
