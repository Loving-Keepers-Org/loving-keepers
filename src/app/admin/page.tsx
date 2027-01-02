import type { Metadata } from "next"
import { OverviewView, type Task, type Tone } from "@/components/admin/overview/view"
import { requireArea } from "@/lib/auth/session"
import { greeting } from "@/lib/admin/greeting"
import { parsePeriod, type Overview } from "@/lib/admin/overview"
import { createClient } from "@/lib/supabase/server"

// Fresh greeting on every visit.
export const dynamic = "force-dynamic"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

const TONE_ORDER: Record<Tone, number> = { urgent: 0, attention: 1, routine: 2 }
const ISSUE_LABEL = { emergency: "Emergency", incident: "Incident", complaint: "Complaint", dispute: "Payment dispute" } as const

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const period = parsePeriod((await searchParams).period)
  const db = await createClient()
  const oldest = (q: { data: { at: string | null }[] | null; count: number | null }) => ({ n: q.count ?? 0, at: q.data?.[0]?.at ?? null })

  const [overview, issues, searching, failed, chats, toMatch, toReview, apps, flags, unpaid, holiday] = await Promise.all([
    db.rpc("admin_overview", { p_period: period }),
    db.from("issues").select("id, type, description, created_at").in("status", ["open", "investigating"]).order("created_at", { ascending: true }).limit(50),
    db.from("bookings").select("at:caregiver_search_since", { count: "exact" }).not("caregiver_search_since", "is", null).in("status", ["awaiting_payment", "confirmed"]).order("caregiver_search_since").limit(1),
    db.from("payout_transfers").select("at:updated_at", { count: "exact" }).eq("status", "failed").order("updated_at").limit(1),
    db.from("support_conversations").select("at:last_message_at", { count: "exact" }).eq("status", "open").eq("last_sender", "visitor").order("last_message_at").limit(1),
    db.from("booking_requests").select("at:created_at", { count: "exact" }).eq("status", "requested").order("created_at").limit(1),
    db.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested").eq("needs_review", true).is("reviewed_at", null),
    db.from("caregivers").select("at:application_submitted_at", { count: "exact" }).in("status", ["applied", "checks", "interview"]).not("application_submitted_at", "is", null).order("application_submitted_at").limit(1),
    db.from("reconciliation_flags").select("at:created_at", { count: "exact" }).is("resolved_at", null).order("created_at").limit(1),
    db.from("bookings").select("at:created_at", { count: "exact" }).eq("status", "awaiting_payment").order("created_at").limit(1),
    db.from("public_holidays").select("name").eq("day", new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date())).maybeSingle(),
  ])
  const o = overview.data as unknown as Overview | null

  // The work queue: everything waiting on the team, worst first, then longest waiting.
  const tasks: Task[] = []
  const openIssues = issues.data ?? []
  for (const i of openIssues.slice(0, 5)) {
    tasks.push({ tone: i.type === "emergency" || i.type === "incident" ? "urgent" : "attention", title: `${ISSUE_LABEL[i.type]}: ${i.description.slice(0, 80)}${i.description.length > 80 ? "…" : ""}`, details: "Open issue", since: i.created_at, href: `/admin/issues/${i.id}`, action: "Open issue" })
  }
  if (openIssues.length > 5) tasks.push({ tone: "attention", title: `${openIssues.length - 5} more open issues`, details: "Issues log", since: null, href: "/admin/issues", action: "See all" })
  const add = (q: { n: number; at: string | null }, t: Omit<Task, "since">) => q.n > 0 && tasks.push({ ...t, since: q.at })
  const s = oldest(searching), f = oldest(failed), c = oldest(chats), m = oldest(toMatch), a = oldest(apps), fl = oldest(flags), u = oldest(unpaid)
  add(s, { tone: "urgent", title: `${s.n} ${s.n === 1 ? "booking has" : "bookings have"} no caregiver`, details: "Offers declined or expired", href: "/admin/bookings", action: "Find caregiver" })
  add(f, { tone: "urgent", title: `${f.n} caregiver ${f.n === 1 ? "payout" : "payouts"} failed`, details: "Paystack could not send the transfer", href: "/admin/payouts?tab=failed", action: "Retry" })
  add(c, { tone: "attention", title: `${c.n} ${c.n === 1 ? "person" : "people"} waiting in help chat`, details: "Waiting for a reply", href: "/admin/inbox", action: "Reply" })
  add(m, { tone: "attention", title: `${m.n} care ${m.n === 1 ? "request" : "requests"} to match`, details: toReview.count ? `${toReview.count} sensitive, waiting for review` : "Shortlist caregivers", href: "/admin/requests", action: "Match" })
  add(a, { tone: "routine", title: `${a.n} caregiver ${a.n === 1 ? "application" : "applications"} to review`, details: "Applied, checks or interview", href: "/admin/caregivers?show=waiting", action: "Review" })
  add(fl, { tone: "routine", title: `${fl.n} Paystack ${fl.n === 1 ? "check" : "checks"} to resolve`, details: "Our records differ from Paystack's", href: "/admin/money", action: "Check" })
  add(u, { tone: "routine", title: `${u.n} ${u.n === 1 ? "booking" : "bookings"} waiting for the family to pay`, details: "Reminders go out automatically", href: "/admin/bookings", action: "View" })
  tasks.sort((x, y) => TONE_ORDER[x.tone] - TONE_ORDER[y.tone] || (x.since ?? "9").localeCompare(y.since ?? "9"))

  const hello = greeting({ name: access.session.profile.full_name ?? "", now: new Date(), urgent: tasks.filter((t) => t.tone === "urgent").length, open: tasks.length, holiday: holiday.data?.name })
  const today = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" }).format(new Date())
  return <OverviewView o={o} tasks={tasks} hello={hello} today={today} period={period} />
}
