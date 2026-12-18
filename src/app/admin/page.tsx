import type { Metadata } from "next"
import Link from "next/link"
import { requireArea } from "@/lib/auth/session"
import { stageCounts } from "@/lib/admin/data"
import { STAGES } from "@/lib/admin/pipeline"
import { AdminNav } from "@/components/admin/admin-nav"
import { createClient } from "@/lib/supabase/server"
import { lagosDateTime } from "@/lib/dates"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

const ISSUE_LABEL = { emergency: "Emergency", incident: "Incident", complaint: "Complaint from a family", dispute: "Payment dispute" } as const

export default async function AdminHome() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const supabase = await createClient()
  const [counts, toMatch, toReview, waiting_family, unpaid, upcoming, flags, alerts, declined, chats] = await Promise.all([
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
  ])
  const waiting = counts.applied + counts.checks + counts.interview

  return (
    <>
      <AdminNav current="overview" />
      <h1 className="text-3xl">Admin console</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {access.session.profile.role === "admin" ? "an admin" : "a coordinator"}, with two-step sign-in.
      </p>
      {!!alerts.data?.length && (
        <section
          aria-labelledby="alerts-heading"
          className={`mt-8 rounded-xl bg-card p-6 ${alerts.data.some((i) => i.type === "emergency") ? "ring-2 ring-destructive" : "ring-1 ring-border"}`}
        >
          <h2 id="alerts-heading" className="text-xl">
            {alerts.data.length} open {alerts.data.length === 1 ? "issue" : "issues"} to look into
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {alerts.data.map((i) => (
              <li key={i.id}>
                <Link href={`/admin/issues/${i.id}`} className="inline-flex min-h-11 flex-col justify-center underline underline-offset-4">
                  <span className="font-bold">
                    {ISSUE_LABEL[i.type]}, {lagosDateTime(i.created_at)}
                  </span>
                </Link>
                <span className="block text-base text-muted-foreground">{i.description}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            <Link href="/admin/issues" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Open the issues log
            </Link>
          </p>
        </section>
      )}
      <section className={`mt-8 rounded-xl bg-card p-6 ${chats.count ? "ring-2 ring-accent" : ""}`}>
        <h2 className="text-xl">Help chat</h2>
        <p className="mt-2">
          {chats.count
            ? `${chats.count} ${chats.count === 1 ? "person is" : "people are"} waiting for a reply.`
            : "Nobody is waiting for a reply."}
        </p>
        <p className="mt-4">
          <Link href="/admin/inbox" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the inbox
          </Link>
        </p>
      </section>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Care requests</h2>
        <p className="mt-2">
          {toMatch.count ? `${toMatch.count} to match` : "Nothing to match"}
          {toReview.count ? `, ${toReview.count} of them sensitive and waiting for review` : ""}.{" "}
          {waiting_family.count ? `${waiting_family.count} waiting for the family to choose.` : ""}
        </p>
        <p className="mt-4">
          <Link href="/admin/requests" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the requests
          </Link>
        </p>
      </section>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Bookings and money</h2>
        <p className="mt-2">
          {upcoming.count ?? 0} confirmed or in progress, {unpaid.count ?? 0} waiting for the family to pay.{" "}
          {flags.count ? `${flags.count} payment ${flags.count === 1 ? "check needs" : "checks need"} a look.` : "No payment checks open."}{" "}
          {declined.count ? `${declined.count} ${declined.count === 1 ? "offer was" : "offers were"} declined this week.` : ""}
        </p>
        <p className="mt-4 flex flex-wrap gap-x-6">
          <Link href="/admin/bookings" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the bookings
          </Link>
          <Link href="/admin/payouts" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the payout queue
          </Link>
          <Link href="/admin/money" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open money
          </Link>
        </p>
      </section>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Caregiver applications</h2>
        <p className="mt-2 text-muted-foreground">
          {waiting === 0 ? "Nothing waiting for review." : `${waiting} waiting for a coordinator.`}
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {STAGES.map((s) => (
            <li key={s.key}>
              <Link
                href={`/admin/caregivers?stage=${s.key}`}
                className="flex flex-col rounded-md bg-mist p-4 hover:ring-1 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-2xl font-bold">{counts[s.key]}</span>
                <span>{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4">
          <Link href="/admin/caregivers?stage=draft" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {counts.draft} started but not sent
          </Link>
        </p>
      </section>
    </>
  )
}
