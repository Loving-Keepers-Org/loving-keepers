import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { WaitlistFilters } from "./waitlist"

/** Waitlist rows matching the filters, newest first, read as the signed-in staff member. */
/** One page of the waitlist (rows from..to), with the total count for the filters. */
export async function loadWaitlist(f: WaitlistFilters, range = { from: 0, to: 24 }) {
  const supabase = await createClient()
  let query = supabase
    .from("caregiver_waitlist")
    .select("id, full_name, phone, whatsapp, email, state, area, services, experience, availability, caregiver_certificate, bls_certificate, police_certificate, note, source, status, staff_note, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id")
    .range(range.from, range.to)
  if (f.status !== "all") query = query.eq("status", f.status)
  if (f.state) query = query.eq("state", f.state)
  if (f.service) query = query.contains("services", [f.service])
  if (f.certs !== "all") {
    const ok = f.certs === "has" ? ["has"] : ["has", "willing"]
    query = query.in("caregiver_certificate", ok).in("bls_certificate", ok).in("police_certificate", ok)
  }
  if (f.q) {
    const q = f.q.replace(/[%,()]/g, " ")
    query = query.or(`full_name.ilike.%${q}%,area.ilike.%${q}%,phone.ilike.%${q}%`)
  }
  return query
}
