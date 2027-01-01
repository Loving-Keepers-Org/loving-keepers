import "server-only"
import { cache } from "react"
import { createPublicClient } from "@/lib/supabase/public"
import type { AreaOption } from "@/lib/area-options"

/**
 * Every LGA, for the State and LGA dropdowns: open ones take bookings, the rest take waitlist
 * sign-ups and caregiver applications. One read per request.
 */
export const getAreas = cache(async (): Promise<AreaOption[]> => {
  const db = createPublicClient()
  if (!db) return []
  const { data } = await db.from("service_areas").select("id, name, state, active, centre_lat, centre_lng").order("state").order("name").limit(1000)
  return (data ?? []).map((a) => ({ id: a.id, name: a.name, state: a.state ?? "", open: a.active, lat: a.centre_lat, lng: a.centre_lng }))
})

/** Whether the map and street suggestions can be shown (a Geoapify key is set). */
export function mapEnabled(): boolean {
  return Boolean(process.env.GEOAPIFY_API_KEY)
}
