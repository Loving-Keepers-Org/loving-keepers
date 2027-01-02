import { Payload } from "./templates/format"
import { render } from "./templates"

// How a queued message looks in the bell: the email's subject as the title, its first real
// paragraph as the line under it, and a button to the page it's about. The words come from the
// same templates as the email, so the bell never says something the email doesn't.

export type Area = "family" | "caregiver" | "admin"
export type Kind = "booking" | "visit" | "payment" | "message" | "account" | "alert" | "care"
export type InAppItem = { id: string; title: string; body: string; href: string; action: string; kind: Kind; chat: boolean; at: string; unread: boolean }

export const AREA_HOME: Record<Area, string> = { family: "/account", caregiver: "/caregiver", admin: "/admin" }

type Link = { href: string; action: string; kind: Kind; chat?: boolean }
type Row = { id: string; template: string; payload: unknown; read_at: string | null; created_at: string }

const id = (p: Payload, key: string) => (/^[0-9a-f-]{36}$/i.test(p.s(key)) ? p.s(key) : "")
const or = (path: string, key: string, p: Payload, fallback: string) => (id(p, key) ? `${path}/${id(p, key)}` : fallback)

const booking = (p: Payload, action = "View booking", kind: Kind = "booking"): Link => ({ href: or("/account/bookings", "booking_id", p, "/account/bookings"), action, kind })
const request = (p: Payload, action = "View request"): Link => ({ href: or("/account/requests", "request_id", p, "/account/bookings"), action, kind: "booking" })

export const LINKS: Record<string, (p: Payload, area: Area) => Link> = {
  // Families
  request_received: (p) => request(p),
  request_info_needed: (p) => request(p, "Answer"),
  shortlist_ready: (p) => request(p, "Choose a caregiver"),
  no_match: (p) => request(p),
  finding_caregiver: (p) => request(p),
  booking_confirmed_family: (p) => booking(p),
  booking_cancelled_family: (p) => booking(p),
  caregiver_changed: (p) => booking(p),
  caregiver_replaced_family: (p) => booking(p),
  checked_in: (p) => booking(p, "View visit", "visit"),
  checked_out: (p) => booking(p, "View visit", "visit"),
  incident_reported: (p) => booking(p, "See what happened", "alert"),
  review_request: (p) => booking(p, "Leave a review", "visit"),
  refund_sent: () => ({ href: "/account/payments", action: "Payments", kind: "payment" }),
  care_circle_joined: () => ({ href: "/account/people", action: "People", kind: "care" }),
  care_circle_left: () => ({ href: "/account/people", action: "People", kind: "care" }),
  quote_sent: (p) => ({ href: or("/account/quotes", "quote_id", p, "/account/bookings"), action: "See quote", kind: "booking" }),
  placement_payment_requested: () => ({ href: "/account", action: "View", kind: "payment" }),
  placement_paid: () => ({ href: "/account/payments", action: "Payments", kind: "payment" }),

  // Both sides
  reminder_24h: (p, area) => (area === "caregiver" ? { href: "/caregiver/today", action: "Your visits", kind: "visit" } : booking(p, "View booking", "visit")),
  reminder_2h: (p, area) => (area === "caregiver" ? { href: "/caregiver/today", action: "Your visits", kind: "visit" } : booking(p, "View booking", "visit")),
  issue_decided: (p, area) => (area === "caregiver" ? { href: "/caregiver", action: "View", kind: "alert" } : booking(p, "View booking", "alert")),
  support_reply: (_p, area) => ({ href: `${AREA_HOME[area]}?help=messages`, action: "Open chat", kind: "message", chat: true }),

  // Caregivers
  offer_new: () => ({ href: "/caregiver/offers", action: "See offer", kind: "booking" }),
  booking_confirmed_caregiver: () => ({ href: "/caregiver/today", action: "Your visits", kind: "booking" }),
  booking_cancelled: () => ({ href: "/caregiver/today", action: "Your visits", kind: "booking" }),
  booking_reassigned_caregiver: () => ({ href: "/caregiver/today", action: "Your visits", kind: "booking" }),
  payout_released: () => ({ href: "/caregiver/earnings", action: "Earnings", kind: "payment" }),
  caregiver_approved: () => ({ href: "/caregiver/agreement", action: "Next steps", kind: "account" }),
  application_reminder: () => ({ href: "/caregiver/application", action: "Continue", kind: "account" }),
  document_rejected: () => ({ href: "/caregiver/application/documents", action: "Upload again", kind: "account" }),
  document_expiring: () => ({ href: "/caregiver/application/documents", action: "Upload", kind: "account" }),
  caregiver_interview: () => ({ href: "/caregiver", action: "View", kind: "account" }),
  interview_scheduled: () => ({ href: "/caregiver", action: "See details", kind: "account" }),
  interview_reminder: () => ({ href: "/caregiver", action: "See details", kind: "account" }),
  interview_cancelled: () => ({ href: "/caregiver", action: "View", kind: "account" }),
  issue_raised_caregiver: () => ({ href: "/caregiver", action: "View", kind: "alert" }),
  strike_recorded: () => ({ href: "/caregiver", action: "View", kind: "alert" }),

  // Staff
  application_submitted_staff: (p) => ({ href: or("/admin/caregivers", "caregiver_id", p, "/admin/caregivers"), action: "Review", kind: "account" }),
  request_new_staff: (p) => ({ href: or("/admin/requests", "request_id", p, "/admin/requests"), action: "Open request", kind: "booking" }),
  request_info_reply_staff: (p) => ({ href: or("/admin/requests", "request_id", p, "/admin/requests"), action: "Open request", kind: "booking" }),
  booking_needs_caregiver: (p) => ({ href: or("/admin/bookings", "booking_id", p, "/admin/bookings"), action: "Find a caregiver", kind: "booking" }),
  booking_needs_caregiver_urgent: (p) => ({ href: or("/admin/bookings", "booking_id", p, "/admin/bookings"), action: "Find a caregiver", kind: "alert" }),
  issue_raised_staff: (p) => ({ href: or("/admin/issues", "issue_id", p, "/admin/issues"), action: "Open issue", kind: "alert" }),
  support_message_staff: (p) => ({ href: or("/admin/inbox", "conversation_id", p, "/admin/inbox"), action: "Reply", kind: "message" }),
  visit_log_flagged_staff: () => ({ href: "/admin/bookings", action: "Bookings", kind: "visit" }),
  payout_failed_staff: () => ({ href: "/admin/payouts", action: "Payouts", kind: "payment" }),
  payment_flag_staff: () => ({ href: "/admin/money", action: "Check", kind: "payment" }),
  placement_paid_staff: () => ({ href: "/admin/placements", action: "Placements", kind: "payment" }),
  quote_declined_staff: (p) => ({ href: or("/admin/quotes", "quote_id", p, "/admin/quotes"), action: "Open quote", kind: "booking" }),
  area_opened_staff: () => ({ href: "/admin/areas", action: "Areas", kind: "account" }),
  area_thin_staff: () => ({ href: "/admin/areas", action: "Areas", kind: "account" }),
}

/** The first paragraph after the greeting, without links, in one short line. */
export function summary(text: string): string {
  const paras = text.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)
  const main = paras.find((s, i) => !(i === 0 && /^(Hello|Hi|Dear)\b/.test(s))) ?? ""
  const clean = main.replace(/https?:\/\/\S+/g, "").replace(/\s+([.,:;])/g, "$1").replace(/[:\s]+$/, "").replace(/\s+/g, " ").trim()
  return clean.length > 200 ? `${clean.slice(0, 197).replace(/\s+\S*$/, "")}…` : clean
}

export function toInApp(row: Row, area: Area): InAppItem | null {
  // A payload a template can't read (an old or broken row) is left out rather than breaking the whole list.
  let rendered: ReturnType<typeof render>
  try {
    rendered = render(row.template, row.payload)
  } catch {
    return null
  }
  if (!rendered) return null
  const p = new Payload(row.payload && typeof row.payload === "object" ? (row.payload as Record<string, unknown>) : {})
  const link = LINKS[row.template]?.(p, area) ?? { href: AREA_HOME[area], action: "View", kind: "account" as Kind }
  // Family links only make sense in the family area (staff can be sent the odd family message).
  const fits = link.href.startsWith(AREA_HOME[area]) || link.chat
  return { id: row.id, title: rendered.subject, body: summary(rendered.text), href: fits ? link.href : AREA_HOME[area], action: fits ? link.action : "View", kind: link.kind, chat: Boolean(link.chat), at: row.created_at, unread: !row.read_at }
}
