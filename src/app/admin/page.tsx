import type { Metadata } from "next"
import Link from "next/link"
import { requireArea } from "@/lib/auth/session"
import { stageCounts } from "@/lib/admin/data"
import { STAGES } from "@/lib/admin/pipeline"
import { createClient } from "@/lib/supabase/server"
import { lagosDateTime } from "@/lib/dates"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

const ISSUE_LABEL = { emergency: "Emergency", incident: "Incident", complaint: "Complaint from a family", dispute: "Payment dispute" } as const

export default async function AdminHome() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const supabase = await createClient()
  const [counts, toMatch, toReview, waiting_family, unpaid, upcoming, flags, alerts, declined, chats, searching, failedPayouts] = await Promise.all([
    stageCounts(),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested"),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested").eq("needs_review", true).is("reviewed_at", null),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "shortlisted"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_payment"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).in("status", ["confirmed", "in_progress"]),
    supabase.from("reconciliation_flags").select("id", { count: "exact", head: true }).is("resolved_at", null),
    supabase
      .from("issues")
      .select("id, type, description, created_at, booking_id")
      .in("type", ["emergency", "incident", "complaint", "dispute"])
      .in("status", ["open", "investigating"])
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("offers").select("id", { count: "exact", head: true }).eq("status", "declined").gte("responded_at", new Date(Date.now() - 7 * 86400_000).toISOString()),
    supabase.from("support_conversations").select("id", { count: "exact", head: true }).eq("status", "open").eq("last_sender", "visitor"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).not("caregiver_search_since", "is", null).in("status", ["awaiting_payment", "confirmed"]),
    supabase.from("payout_transfers").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ])
  const waiting = counts.applied + counts.checks + counts.interview

  const emergency = !!alerts.data?.some((i) => i.type === "emergency")
  const tiles: Tile[] = [
    { href: "/admin/issues", n: alerts.data?.length ?? 0, label: "Open issues", tone: emergency ? "urgent" : "attention" },
    { href: "/admin/inbox", n: chats.count ?? 0, label: "Waiting in help chat", tone: "attention" },
    { href: "/admin/requests", n: toMatch.count ?? 0, label: toReview.count ? `Requests to match, ${toReview.count} to review` : "Requests to match", tone: "attention" },
    { href: "/admin/bookings", n: searching.count ?? 0, label: "Bookings without a caregiver", tone: "urgent" },
    { href: "/admin/payouts?tab=failed", n: failedPayouts.count ?? 0, label: "Payouts that failed", tone: "urgent" },
    { href: "/admin/money", n: flags.count ?? 0, label: "Payment checks", tone: "attention" },
  ]
  const live = tiles.filter((t) => t.n > 0)

  return (
    <>
      <h1 className="text-3xl">Overview</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {access.session.profile.role === "admin" ? "an admin" : "a coordinator"}, with two-step sign-in.
      </p>

      <section aria-labelledby="attention-h" className="mt-8">
        <h2 id="attention-h" className="text-xl">
          {live.length ? "Needs your attention" : "All clear"}
        </h2>
        {live.length ? (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {live.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className={`flex h-full flex-col gap-1 rounded-xl bg-card p-4 hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring ${t.tone === "urgent" ? "ring-2 ring-destructive" : "ring-2 ring-accent"}`}
                >
                  <span className="text-3xl font-bold tabular-nums">{t.n}</span>
                  <span className="leading-snug">{t.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 rounded-xl bg-card p-4">No open issues, chats, requests to match, failed payouts or payment checks.</p>
        )}
      </section>

      {!!alerts.data?.length && (
        <section aria-labelledby="alerts-heading" className={`mt-8 rounded-xl bg-card p-5 sm:p-6 ${emergency ? "ring-2 ring-destructive" : "ring-1 ring-border"}`}>
          <h2 id="alerts-heading" className="text-xl">
            {alerts.data.length} open {alerts.data.length === 1 ? "issue" : "issues"}
          </h2>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {alerts.data.slice(0, 5).map((i) => (
              <li key={i.id} className="py-2">
                <Link href={`/admin/issues/${i.id}`} className="inline-flex min-h-11 flex-col justify-center underline underline-offset-4">
                  <span className="font-bold">
                    {ISSUE_LABEL[i.type]}, {lagosDateTime(i.created_at)}
                  </span>
                </Link>
                <span className="line-clamp-2 block text-base text-muted-foreground">{i.description}</span>
              </li>
            ))}
          </ul>
          <More href="/admin/issues">{alerts.data.length > 5 ? `See all ${alerts.data.length} issues` : "Open the issues log"}</More>
        </section>
      )}

      <div className="mt-8 grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title="Care requests" href="/admin/requests" cta="Open the requests">
          <Stat n={toMatch.count ?? 0} label="to match" />
          <Stat n={toReview.count ?? 0} label="sensitive, waiting for review" />
          <Stat n={waiting_family.count ?? 0} label="waiting for the family to choose" />
        </Card>
        <Card title="Bookings" href="/admin/bookings" cta="Open the bookings">
          <Stat n={upcoming.count ?? 0} label="confirmed or in progress" />
          <Stat n={unpaid.count ?? 0} label="waiting for the family to pay" />
          <Stat n={declined.count ?? 0} label="offers declined this week" />
        </Card>
        <Card title="Money" href="/admin/payouts" cta="Open payouts">
          <Stat n={failedPayouts.count ?? 0} label="payouts that failed" />
          <Stat n={flags.count ?? 0} label="payment checks open" />
        </Card>
        <Card title="Help chat" href="/admin/inbox" cta="Open the inbox">
          <Stat n={chats.count ?? 0} label={chats.count === 1 ? "person waiting for a reply" : "people waiting for a reply"} />
        </Card>
      </div>

      <section aria-labelledby="apps-h" className="mt-8 rounded-xl bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="apps-h" className="text-xl">
            Caregiver applications
          </h2>
          <span className="text-muted-foreground">{waiting === 0 ? "Nothing waiting for review" : `${waiting} waiting for a coordinator`}</span>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((s) => (
            <li key={s.key}>
              <Link
                href={`/admin/caregivers?show=${s.key === "applied" || s.key === "checks" || s.key === "interview" ? "waiting" : s.key}`}
                className="flex h-full flex-col rounded-lg bg-mist p-4 hover:ring-1 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-2xl font-bold tabular-nums">{counts[s.key]}</span>
                <span className="leading-snug">{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <More href="/admin/caregivers?show=draft">{`${counts.draft} started but not sent`}</More>
      </section>
    </>
  )
}

type Tile = { href: string; n: number; label: string; tone: "urgent" | "attention" }

function Card({ title, href, cta, children }: { title: string; href: string; cta: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-xl bg-card p-5 sm:p-6">
      <h2 className="text-xl">{title}</h2>
      <dl className="mt-3 flex flex-1 flex-col divide-y divide-line">{children}</dl>
      <More href={href}>{cta}</More>
    </section>
  )
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex flex-row-reverse items-baseline justify-end gap-3 py-2">
      <dt className={n ? "" : "text-muted-foreground"}>{label}</dt>
      <dd className="min-w-8 text-2xl font-bold tabular-nums">{n}</dd>
    </div>
  )
}

function More({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <p className="mt-3">
      <Link href={href} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
        {children}
      </Link>
    </p>
  )
}
