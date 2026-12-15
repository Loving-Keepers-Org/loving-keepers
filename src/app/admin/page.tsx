import type { Metadata } from "next"
import Link from "next/link"
import { requireArea } from "@/lib/auth/session"
import { stageCounts } from "@/lib/admin/data"
import { STAGES } from "@/lib/admin/pipeline"
import { AdminNav } from "@/components/admin/admin-nav"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

export default async function AdminHome() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const supabase = await createClient()
  const [counts, toMatch, toReview, waiting_family, unpaid, upcoming, flags] = await Promise.all([
    stageCounts(),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested"),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested").eq("needs_review", true).is("reviewed_at", null),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "shortlisted"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_payment"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).in("status", ["confirmed", "in_progress"]),
    supabase.from("reconciliation_flags").select("id", { count: "exact", head: true }).is("resolved_at", null),
  ])
  const waiting = counts.applied + counts.checks + counts.interview

  return (
    <>
      <AdminNav current="overview" />
      <h1 className="text-3xl">Admin console</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {access.session.profile.role === "admin" ? "an admin" : "a coordinator"}, with two-step sign-in.
      </p>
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
          {flags.count ? `${flags.count} payment ${flags.count === 1 ? "check needs" : "checks need"} a look.` : "No payment checks open."}
        </p>
        <p className="mt-4 flex flex-wrap gap-x-6">
          <Link href="/admin/bookings" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Open the bookings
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
