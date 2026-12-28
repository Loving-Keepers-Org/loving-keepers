// The audit log viewer: plain names for tables, the fields that changed, and the query-string filters.

export const ENTITY_LABEL: Record<string, string> = {
  settings: "Setting",
  services: "Service",
  packages: "Package",
  service_areas: "Service area",
  public_holidays: "Public holiday",
  bookings: "Booking",
  booking_requests: "Care request",
  shortlists: "Shortlist",
  offers: "Offer",
  visits: "Visit",
  payments: "Payment",
  refunds: "Refund",
  payouts: "Payout",
  reconciliation_flags: "Money flag",
  issues: "Issue",
  reviews: "Review",
  profiles: "Person",
  caregivers: "Caregiver",
  caregiver_services: "Caregiver service",
  caregiver_documents: "Caregiver document",
  caregiver_checks: "Caregiver check",
  caregiver_strikes: "Reliability strike",
  authorised_contacts: "Authorised contact",
  family_blocks: "Family block",
  care_circle_subscriptions: "Care Circle subscription",
}

export const ENTITY_GROUPS: { label: string; entities: string[] }[] = [
  { label: "Settings and rate card", entities: ["settings", "services", "packages", "service_areas", "public_holidays"] },
  { label: "Money", entities: ["payments", "refunds", "payouts", "reconciliation_flags", "care_circle_subscriptions"] },
  { label: "Bookings", entities: ["bookings", "booking_requests", "shortlists", "offers", "visits", "issues", "reviews"] },
  {
    label: "People",
    entities: [
      "profiles",
      "caregivers",
      "caregiver_services",
      "caregiver_documents",
      "caregiver_checks",
      "caregiver_strikes",
      "authorised_contacts",
      "family_blocks",
    ],
  },
]

const IGNORED = new Set(["updated_at", "created_at"])

export type Change = { field: string; before: string; after: string }

export function showValue(v: unknown): string {
  if (v === null || v === undefined) return "empty"
  const s = typeof v === "string" ? v : JSON.stringify(v)
  return s.length > 160 ? `${s.slice(0, 157)}...` : s
}

/** Fields that differ between the two row images. An insert lists what was set; a delete what was there. */
export function changes(before: unknown, after: unknown): Change[] {
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !IGNORED.has(k) && k !== "id")
  return keys
    .filter((k) => JSON.stringify(b[k] ?? null) !== JSON.stringify(a[k] ?? null))
    .map((k) => ({ field: k.replaceAll("_", " "), before: showValue(b[k]), after: showValue(a[k]) }))
}

/** Where an entry's record can be opened in the console, if anywhere. */
export function entityHref(entity: string, id: string | null, row: unknown): string | null {
  if (!id) return null
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>
  switch (entity) {
    case "bookings":
      return `/admin/bookings/${id}`
    case "booking_requests":
      return `/admin/requests/${id}`
    case "caregivers":
      return `/admin/caregivers/${id}`
    case "issues":
      return `/admin/issues/${id}`
    case "offers":
    case "visits":
    case "payments":
    case "payouts":
    case "reviews":
      return typeof r.booking_id === "string" ? `/admin/bookings/${r.booking_id}` : null
    case "settings":
    case "services":
    case "packages":
    case "service_areas":
      return "/admin/settings"
    default:
      return null
  }
}

export type AuditFilters = { entity: string | null; actor: string | null; from: string | null; to: string | null; page: number }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseAuditFilters(q: Record<string, string | undefined>): AuditFilters {
  const page = Number(q.page)
  return {
    entity: q.entity && (q.entity in ENTITY_LABEL || ENTITY_GROUPS.some((g) => g.label === q.entity)) ? q.entity : null,
    actor: q.actor === "system" || (q.actor && UUID.test(q.actor)) ? q.actor : null,
    from: q.from && DATE.test(q.from) ? q.from : null,
    to: q.to && DATE.test(q.to) ? q.to : null,
    page: Number.isSafeInteger(page) && page > 1 ? Math.min(page, 1000) : 1,
  }
}

/** Entities to show for a filter value: one table, or every table in a group. */
export function entitiesFor(entity: string | null): string[] | null {
  if (!entity) return null
  return ENTITY_GROUPS.find((g) => g.label === entity)?.entities ?? [entity]
}

/** Start of a Lagos calendar day (UTC+1, no daylight saving) as an ISO instant. */
export function lagosDayStart(date: string, addDays = 0): string {
  const d = new Date(`${date}T00:00:00+01:00`)
  d.setUTCDate(d.getUTCDate() + addDays)
  return d.toISOString()
}
