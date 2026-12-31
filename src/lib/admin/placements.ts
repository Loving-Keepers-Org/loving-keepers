import type { Database } from "@/lib/supabase/database.types"

// Custom placement enquiries, as the team tracks them. The steps follow the placement service in
// the website copy: assess the requirements, source and check candidates, share a shortlist,
// coordinate the placement, then follow up.

export type PlacementStatus = Database["public"]["Enums"]["placement_status"]

export const PLACEMENT_STATUSES: PlacementStatus[] = [
  "new",
  "under_review",
  "info_needed",
  "quote_sent",
  "sourcing",
  "candidates_shared",
  "placed",
  "follow_up",
  "completed",
  "closed",
]

export const PLACEMENT_STATUS_LABEL: Record<PlacementStatus, string> = {
  new: "New enquiry",
  under_review: "Under review",
  info_needed: "More information required",
  quote_sent: "Fee quoted",
  sourcing: "Sourcing candidates",
  candidates_shared: "Candidates shared",
  placed: "Placed",
  follow_up: "Post-placement follow-up",
  completed: "Completed",
  closed: "Did not go ahead",
}

/** What the status means, shown when choosing it. */
export const PLACEMENT_STATUS_HINT: Record<PlacementStatus, string> = {
  new: "Not looked at yet.",
  under_review: "Discussing and assessing the family's requirements.",
  info_needed: "Waiting for the family to tell us more.",
  quote_sent: "The placement fee has been quoted; waiting for the family to agree.",
  sourcing: "Finding candidates and checking identity, training, experience and references.",
  candidates_shared: "Shortlist sent; the family is speaking to candidates and choosing.",
  placed: "Caregiver chosen; duties, schedule, start date and terms agreed.",
  follow_up: "The caregiver has started; follow-up as set out in the placement agreement.",
  completed: "Follow-up finished.",
  closed: "The placement did not go ahead. Say why.",
}

/** The filter tabs on the list: work in hand, then finished. */
export const PLACEMENT_FILTERS = [
  { key: "open", label: "Open", statuses: ["new", "under_review", "info_needed", "quote_sent", "sourcing", "candidates_shared"] },
  { key: "placed", label: "Placed", statuses: ["placed", "follow_up"] },
  { key: "done", label: "Completed or closed", statuses: ["completed", "closed"] },
] as const satisfies readonly { key: string; label: string; statuses: readonly PlacementStatus[] }[]

/** Enquiries waiting on the team, not the family, for longer than this many days are flagged. */
export const PLACEMENT_STALE_DAYS = 3

export function placementStale(status: PlacementStatus, changedAt: string, now = new Date()) {
  if (["info_needed", "quote_sent", "candidates_shared", "placed", "follow_up", "completed", "closed"].includes(status)) return false
  return now.getTime() - new Date(changedAt).getTime() > PLACEMENT_STALE_DAYS * 24 * 3600_000
}

export const ARRANGEMENT_LABEL: Record<string, string> = { long_term: "Long-term", live_in: "Live-in", direct_employment: "Direct employment" }
export const RELOCATION_LABEL: Record<string, string> = { yes: "Yes", no: "No", not_sure: "Not sure yet" }
