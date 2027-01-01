import "server-only"
import { cache } from "react"
import { getFamily } from "@/lib/family/data"
import { lagosToday } from "@/lib/validation/quote"
import { requestStage, type Stage } from "@/lib/family/stage"

// Everything a customer has asked for, one row per request with the stage it has reached, for the
// home page and the bookings list. Row level security limits it to their own requests and the ones
// shared with them through a care circle.

export const NEEDS_YOU: Stage[] = ["info_needed", "choose", "awaiting_payment"]
export const PAST: Stage[] = ["completed"]
export const CLOSED: Stage[] = ["cancelled", "no_match"]

export type CareRow = {
  id: string
  stage: Stage
  href: string
  who: string
  service: string
  startAt: string
  hours: number
}

export const getCare = cache(async () => {
  const { supabase } = await getFamily()
  const [requests, circles, quoteRows] = await Promise.all([
    supabase
      .from("booking_requests")
      .select("id, status, start_at, hours, service_code, care_recipient_id, review_started_at, care_recipients(name), services(name), bookings(id, status, created_at)")
      .order("start_at", { ascending: false })
      .limit(200),
    supabase.rpc("my_care_circles"),
    // Quotes sent to this email that are still open.
    supabase.from("quotes").select("id, title, price_kobo, expires_on, status").eq("status", "sent").gte("expires_on", lagosToday()).order("expires_on"),
  ])
  const list = requests.data ?? []
  const ids = list.map((r) => r.id)
  const { data: waiting } = ids.length
    ? await supabase.from("request_questions").select("request_id").is("answered_at", null).in("request_id", ids)
    : { data: [] as { request_id: string }[] }
  const asked = new Set((waiting ?? []).map((w) => w.request_id))
  const shared = circles.data ?? []
  // Care circle members can't read the recipient's record, so their names come from the circle.
  const circleName = new Map(shared.map((c) => [c.care_recipient_id, c.recipient_name]))

  const rows: CareRow[] = list.map((r) => {
    const live = r.bookings.find((b) => b.status !== "cancelled")
    const latest = [...r.bookings].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    const stage = requestStage({ status: r.status, reviewStartedAt: r.review_started_at, openQuestion: asked.has(r.id), bookingStatus: live?.status ?? latest?.status ?? null })
    return {
      id: r.id,
      stage,
      href: live ? `/account/bookings/${live.id}` : `/account/requests/${r.id}`,
      who: r.care_recipients?.name ?? circleName.get(r.care_recipient_id) ?? "your relative",
      service: r.services?.name ?? r.service_code,
      startAt: r.start_at,
      hours: r.hours,
    }
  })
  return { rows, shared, quotes: quoteRows.data ?? [], failed: Boolean(requests.error) }
})

/** Still going: not completed, cancelled or unmatched. Soonest first. */
export function activeRows(rows: CareRow[]) {
  return rows.filter((r) => !PAST.includes(r.stage) && !CLOSED.includes(r.stage)).sort((a, b) => a.startAt.localeCompare(b.startAt))
}
