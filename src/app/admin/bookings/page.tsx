import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { lagosDayStart } from "@/lib/admin/audit"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import type { BookingStatus } from "@/lib/family/booking"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Bookings | Loving Keepers admin" }

const FILTERS: { key: BookingStatus; label: string }[] = [
  { key: "awaiting_payment", label: "Not paid yet" },
  { key: "confirmed", label: "Confirmed" },
  { key: "in_progress", label: "In progress" },
  { key: "review_window", label: "Finished" },
  { key: "issue_raised", label: "Problem raised" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
]

const DATE = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Q = { status?: string; from?: string; to?: string; area?: string; service?: string }

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const q = await searchParams
  const status = FILTERS.find((f) => f.key === q.status)?.key ?? "confirmed"
  const from = q.from && DATE.test(q.from) ? q.from : null
  const to = q.to && DATE.test(q.to) ? q.to : null
  const area = q.area && UUID.test(q.area) ? q.area : null
  const service = q.service && /^[a-z_]{2,40}$/.test(q.service) ? q.service : null
  const upcoming = status === "awaiting_payment" || status === "confirmed" || status === "in_progress"

  const keep = new URLSearchParams(Object.entries({ from, to, area, service }).filter((e): e is [string, string] => !!e[1]))
  const hrefFor = (s: BookingStatus) => `/admin/bookings?${new URLSearchParams([["status", s], ...keep]).toString()}`

  const supabase = await createClient()
  // The same date, area and service filters apply to the list and to every count.
  function filtered<T extends { gte: (c: string, v: string) => T; lt: (c: string, v: string) => T; eq: (c: string, v: string) => T }>(
    query: T,
  ): T {
    let r = query
    if (from) r = r.gte("start_at", lagosDayStart(from))
    if (to) r = r.lt("start_at", lagosDayStart(to, 1))
    if (area) r = r.eq("booking_requests.area_id", area)
    if (service) r = r.eq("booking_requests.service_code", service)
    return r
  }
  // Bookings nobody on the family's list took: the team finds a caregiver, or cancels and refunds.
  const { data: searching } = await supabase
    .from("bookings")
    .select("id, start_at, status, caregiver_search_since, caregiver_search_urgent_at, care_recipients(name), booking_requests(services(name))")
    .not("caregiver_search_since", "is", null)
    .in("status", ["awaiting_payment", "confirmed"])
    .order("start_at")
    .limit(50)
  const [{ data: rows, error }, { data: areas }, { data: services }, ...counts] = await Promise.all([
    filtered(
      supabase
        .from("bookings")
        .select(
          "id, start_at, end_at, service_kobo, care_recipients(name), booking_requests!inner(area_id, service_code, services(name), service_areas(name)), caregivers(profiles!caregivers_profile_id_fkey(full_name))",
        )
        .eq("status", status),
    )
      .order("start_at", { ascending: upcoming })
      .limit(100),
    supabase.from("service_areas").select("id, name, city").order("city").order("name"),
    supabase.from("services").select("code, name").order("sort_order"),
    ...FILTERS.map((f) =>
      filtered(
        supabase
          .from("bookings")
          .select("id, booking_requests!inner(area_id, service_code)", { count: "exact", head: true })
          .eq("status", f.key),
      ),
    ),
  ])
  const anyFilter = !!(from || to || area || service)

  return (
    <>
      <AdminNav current="bookings" />
      <h1 className="text-3xl">Bookings</h1>

      {!!searching?.length && (
        <section aria-labelledby="searching-heading" className="mt-6 rounded-xl bg-tint-marigold p-5">
          <h2 id="searching-heading" className="text-xl">
            Needs a caregiver ({searching.length})
          </h2>
          <p className="mt-1 text-base">
            Nobody on the family&apos;s list took these. Replace the caregiver from the booking, or cancel it with a full refund. Nothing is
            cancelled automatically.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {searching.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/bookings/${b.id}`} className="font-bold underline underline-offset-4">
                  {b.booking_requests?.services?.name ?? "Care"} for {b.care_recipients?.name ?? "a client"}, {lagosDateTime(b.start_at)}
                </Link>
                <span className="text-base">
                  {" "}
                  · {b.status === "confirmed" ? "paid" : "not paid yet"}
                  {b.caregiver_search_urgent_at ? " · starts within 3 hours" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form method="get" className="mt-6 grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <input type="hidden" name="status" value={status} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="from">Starting from</Label>
          <Input id="from" name="from" type="date" defaultValue={from ?? ""} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="to">Starting by</Label>
          <Input id="to" name="to" type="date" defaultValue={to ?? ""} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="area">Area</Label>
          <Select id="area" name="area" defaultValue={area ?? ""}>
            <option value="">All areas</option>
            {(areas ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}, {a.city}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="service">Service</Label>
          <Select id="service" name="service" defaultValue={service ?? ""}>
            <option value="">All services</option>
            {(services ?? []).map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" variant="outline">
            Filter
          </Button>
          {anyFilter && (
            <Link href={`/admin/bookings?status=${status}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
              Clear
            </Link>
          )}
        </div>
      </form>

      <nav aria-label="Booking status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f, i) => (
            <li key={f.key}>
              <Link
                href={hrefFor(f.key)}
                aria-current={f.key === status ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  f.key === status ? "border-foreground bg-foreground text-background" : "border-input bg-surface hover:bg-mist",
                )}
              >
                {f.label}
                <span className="font-normal">({counts[i].count ?? 0})</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">
          {anyFilter ? "No bookings match these filters." : "Nothing here right now."}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((b) => (
            <li key={b.id}>
              <Link
                href={`/admin/bookings/${b.id}`}
                className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-lg font-bold">
                  {b.booking_requests?.services?.name ?? "Care"} for {b.care_recipients?.name ?? "a client"}
                </span>
                <span className="text-base text-muted-foreground">
                  {lagosDateTime(b.start_at)} · {b.booking_requests?.service_areas?.name ?? "Area not set"} ·{" "}
                  {b.caregivers?.profiles?.full_name ?? "Caregiver"} · {formatNaira(b.service_kobo)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
