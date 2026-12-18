import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { WaitlistFilters } from "./waitlist"

/** Waitlist rows matching the filters, newest first, read as the signed-in staff member. */
export async function loadWaitlist(f: WaitlistFilters, limit = 500) {
  const supabase = await createClient()
  let query = supabase
    .from("caregiver_waitlist")
    .select("id, full_name, phone, whatsapp, email, state, area, services, experience, availability, note, source, status, staff_note, created_at")
    .order("created_at", { ascending: false })
    .limit(limit)
  if (f.status !== "all") query = query.eq("status", f.status)
  if (f.state) query = query.eq("state", f.state)
  if (f.service) query = query.contains("services", [f.service])
  if (f.q) {
    const q = f.q.replace(/[%,()]/g, " ")
    query = query.or(`full_name.ilike.%${q}%,area.ilike.%${q}%,phone.ilike.%${q}%`)
  }
  return query
}
