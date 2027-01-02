import type { Metadata } from "next"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pager } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs, byDay, dayLabel, lagosTime } from "@/components/admin/list-ui"
import { Label } from "@/components/ui/label"
import { DateFilter } from "@/components/ui/pickers"
import { Select } from "@/components/ui/select"
import { lagosDayStart } from "@/lib/admin/audit"
import { paging } from "@/lib/admin/paging"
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

type Q = { status?: string; from?: string; to?: string; area?: string; service?: string; page?: string }

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const q = await searchParams
  const status = FILTERS.find((f) => f.key === q.status)?.key ?? "confirmed"
  const from = q.from && DATE.test(q.from) ? q.from : null
  const to = q.to && DATE.test(q.to) ? q.to : null
  const area = q.area && UUID.test(q.area) ? q.area : null
  const service = q.service && /^[a-z_]{2,40}$/.test(q.service) ? q.service : null
  const pg = paging(q.page)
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
  const [{ data: rows, error, count: total }, { data: areas }, { data: services }, ...counts] = await Promise.all([
    filtered(
      supabase
        .from("bookings")
        .select(
          "id, start_at, end_at, service_kobo, care_recipients(name), booking_requests!inner(area_id, service_code, services(name), service_areas(name)), caregivers(profiles!caregivers_profile_id_fkey(full_name))",
          { count: "exact" },
        )
        .eq("status", status),
    )
      .order("start_at", { ascending: upcoming })
      .order("id")
      .range(pg.from, pg.to),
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
  const areaName = areas?.find((a) => a.id === area)
  const serviceName = services?.find((x) => x.code === service)?.name
  const active = [
    from && `From ${dayLabel(`${from}T12:00:00Z`)}`,
    to && `By ${dayLabel(`${to}T12:00:00Z`)}`,
    areaName && `${areaName.name}, ${areaName.city}`,
    serviceName,
  ].filter(Boolean) as string[]
  const today = new Date().toISOString().slice(0, 10)
  const groups = byDay(rows ?? [], (b) => b.start_at)

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl">Bookings</h1>
        <p className="text-muted-foreground">{upcoming ? "Soonest first" : "Newest first"}</p>
      </div>

      {!!searching?.length && (
        <section aria-labelledby="searching-heading" className="mt-6 rounded-xl bg-card ring-2 ring-destructive">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-4">
            <h2 id="searching-heading" className="text-xl">
              Needs a caregiver <Badge tone="urgent">{searching.length}</Badge>
            </h2>
            <p className="text-base text-muted-foreground">Nothing is cancelled automatically.</p>
          </div>
          <p className="px-5 pt-1 text-base">Nobody on the customer&apos;s list took these. Replace the caregiver from the booking, or cancel it with a full refund.</p>
          <ul className="mt-3 flex flex-col divide-y divide-line border-t border-line">
            {searching.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/bookings/${b.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-mist focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring">
                  <span className="font-bold">
                    {b.booking_requests?.services?.name ?? "Care"} for {b.care_recipients?.name ?? "a client"}
                  </span>
                  <span className="text-muted-foreground">{lagosDateTime(b.start_at)}</span>
                  <span className="flex gap-2">
                    {b.caregiver_search_urgent_at && <Badge tone="urgent">Starts within 3 hours</Badge>}
                    <Badge tone={b.status === "confirmed" ? "info" : "quiet"}>{b.status === "confirmed" ? "Paid" : "Not paid yet"}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6">
        <StatusTabs
          label="Booking status"
          tabs={FILTERS.map((f, i) => ({ href: hrefFor(f.key), label: f.label, count: counts[i].count ?? 0, current: f.key === status, alert: f.key === "issue_raised" }))}
        />
      </div>

      <details open={anyFilter} className="group mt-4 rounded-xl bg-card ring-1 ring-border">
        <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2 [&::-webkit-details-marker]:hidden">
          <span className="font-bold">Filters</span>
          {active.length ? active.map((a) => <Badge key={a} tone="info">{a}</Badge>) : <span className="text-muted-foreground">Dates, area and service</span>}
          <ChevronDown aria-hidden className="ml-auto size-5 transition-transform group-open:rotate-180" />
        </summary>
        <form method="get" className="grid gap-4 border-t border-line p-5 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <input type="hidden" name="status" value={status} />
          <div className="float-field" data-float="auto">
            <Label htmlFor="from" className="float-label">Starting from</Label>
            <DateFilter id="from" name="from" defaultValue={from ?? ""} min="2026-01-01" max={`${Number(today.slice(0, 4)) + 1}-12-31`} />
          </div>
          <div className="float-field" data-float="auto">
            <Label htmlFor="to" className="float-label">Starting by</Label>
            <DateFilter id="to" name="to" defaultValue={to ?? ""} min="2026-01-01" max={`${Number(today.slice(0, 4)) + 1}-12-31`} />
          </div>
          <div className="float-field" data-float="auto">
            <Label htmlFor="area" className="float-label">Area</Label>
            <Select id="area" name="area" defaultValue={area ?? ""}>
              <option value="">All areas</option>
              {(areas ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}, {a.city}
                </option>
              ))}
            </Select>
          </div>
          <div className="float-field" data-float="auto">
            <Label htmlFor="service" className="float-label">Service</Label>
            <Select id="service" name="service" defaultValue={service ?? ""}>
              <option value="">All services</option>
              {(services ?? []).map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
            <Button type="submit">Apply filters</Button>
            {anyFilter && (
              <Link href={`/admin/bookings?status=${status}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Clear filters
              </Link>
            )}
          </div>
        </form>
      </details>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length && pg.page > 1 ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">This page is past the end of the list. <Link href={`/admin/bookings?status=${status}`} className="underline underline-offset-4">Back to the first page</Link></p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">{anyFilter ? "No bookings match these filters." : "Nothing here right now."}</p>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="mb-2 text-lg">
                {g.label} <span className="font-normal text-muted-foreground">({g.rows.length})</span>
              </h2>
              <RowHead cols={COLS}>
                <span>Care</span>
                <span>Time</span>
                <span>Area</span>
                <span>Caregiver</span>
                <span className="text-right">Care price</span>
              </RowHead>
              <RowList>
                {g.rows.map((b) => (
                  <Row key={b.id} href={`/admin/bookings/${b.id}`} cols={COLS}>
                    <span className="min-w-0">
                      <span className="block font-bold">{b.booking_requests?.services?.name ?? "Care"}</span>
                      <span className="block text-muted-foreground">for {b.care_recipients?.name ?? "a client"}</span>
                    </span>
                    <span className="tabular-nums">
                      {lagosTime(b.start_at)}
                      {b.end_at && <span className="text-muted-foreground"> to {lagosTime(b.end_at)}</span>}
                    </span>
                    <span className="text-muted-foreground lg:text-foreground">{b.booking_requests?.service_areas?.name ?? "Area not set"}</span>
                    <span className={b.caregivers?.profiles?.full_name ? "" : "text-muted-foreground"}>{b.caregivers?.profiles?.full_name ?? "No caregiver yet"}</span>
                    <span className="font-bold tabular-nums lg:text-right">{formatNaira(b.service_kobo)}</span>
                  </Row>
                ))}
              </RowList>
            </section>
          ))}
          <Pager path="/admin/bookings" params={{ status, from, to, area, service }} page={pg.page} size={pg.size} total={total ?? 0} noun="bookings" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_7rem]"
