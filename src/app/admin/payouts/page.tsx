import type { Metadata } from "next"
import Link from "next/link"
import { Pager } from "@/components/admin/pager"
import { Row, RowHead, RowList, StatusTabs } from "@/components/admin/list-ui"
import { PayoutQueue, RetryPayout, type QueueRow } from "@/components/admin/money-controls"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Payouts | Loving Keepers admin" }
export const dynamic = "force-dynamic"

const TABS = [
  { key: "due", label: "Due" },
  { key: "on_hold", label: "On hold" },
  { key: "pending", label: "Not yet due" },
  { key: "failed", label: "Failed" },
  { key: "released", label: "Paid" },
] as const
type Tab = (typeof TABS)[number]["key"]

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { tab: raw, page } = await searchParams
  const pg = paging(page)
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : "due"
  const supabase = await createClient()
  // Bring completions and due dates up to the minute before showing the queue.
  await supabase.rpc("refresh_payout_queue")

  const COLUMNS =
    "id, booking_id, status, amount_kobo, held_kobo, released_kobo, eligible_at, released_at, hold_reason, bookings(start_at, status, care_recipients(name), booking_requests(services(name))), caregivers(profiles!caregivers_profile_id_fkey(full_name))"
  // Open payouts are the working set, loaded whole so the tabs and the queue agree. Paid ones are
  // history, loaded a page at a time.
  const [{ data: rows, error }, paid, { data: mode }] = await Promise.all([
    supabase.from("payouts").select(COLUMNS).neq("status", "released").order("eligible_at", { ascending: true, nullsFirst: false }).limit(2000),
    supabase.from("payouts").select(COLUMNS, { count: "exact" }).eq("status", "released").order("released_at", { ascending: false, nullsFirst: false }).order("id").range(pg.from, pg.to),
    supabase.from("settings").select("value").eq("key", "payment_mode").maybeSingle(),
  ])
  const now = Date.now()
  const all = rows ?? []
  const releasable = (p: (typeof all)[number]) => p.amount_kobo - p.held_kobo - p.released_kobo
  const isDue = (p: (typeof all)[number]) =>
    (p.status === "eligible" || p.status === "on_hold") &&
    releasable(p) > 0 &&
    (p.bookings?.status === "cancelled" || (p.eligible_at !== null && new Date(p.eligible_at).getTime() <= now))
  const groups: Record<Tab, typeof all> = {
    due: all.filter(isDue),
    on_hold: all.filter((p) => p.status === "on_hold"),
    pending: all.filter((p) => p.status === "pending" || (p.status === "eligible" && !isDue(p) && releasable(p) > 0)),
    failed: all.filter((p) => p.status === "failed"),
    released: paid.data ?? [],
  }
  // Paying from the Loving Keepers balance, payouts go out by themselves; split mode is marked by hand.
  const automatic = mode?.value === "hold_and_release"
  const shown = groups[tab]
  const describe = (p: (typeof all)[number]) =>
    `${p.bookings?.booking_requests?.services?.name ?? "Care"} for ${p.bookings?.care_recipients?.name ?? "a client"}, ${p.bookings ? lagosDateTime(p.bookings.start_at) : ""}`

  const queue: QueueRow[] = groups.due.map((p) => ({
    id: p.id,
    bookingId: p.booking_id,
    caregiver: p.caregivers?.profiles?.full_name ?? "Caregiver",
    booking: describe(p),
    dueText: p.bookings?.status === "cancelled" ? "Cancelled booking: the caregiver's share" : `Due since ${lagosDateTime(p.eligible_at!)}`,
    releasableKobo: releasable(p),
    note: p.held_kobo > 0 ? `${formatNaira(p.held_kobo)} held for an open issue` : p.released_kobo > 0 ? `${formatNaira(p.released_kobo)} already paid` : null,
  }))

  return (
    <>
      <h1 className="text-3xl">Caregiver payouts</h1>
      {automatic && (
        <p className="mt-2 text-muted-foreground">
          Payouts are sent automatically from the Loving Keepers Paystack balance once they are due. A failed transfer shows under Failed.
        </p>
      )}
      <div className="mt-6">
        <StatusTabs label="Payout status" tabs={TABS.map((t) => ({ href: `/admin/payouts?tab=${t.key}`, label: t.label, count: t.key === "released" ? (paid.count ?? 0) : groups[t.key].length, current: t.key === tab, alert: t.key === "failed" }))} />
      </div>

      <div className="mt-6">
        {error ? (
          <p role="alert" className="font-bold text-destructive">
            The payouts could not be loaded. Refresh the page.
          </p>
        ) : !shown.length ? (
          <p className="rounded-xl bg-card p-6 text-muted-foreground">Nothing here right now.</p>
        ) : tab === "due" && !automatic ? (
          <PayoutQueue rows={queue} splitMode={mode?.value === "split_at_payment"} />
        ) : tab === "failed" ? (
          <ul className="flex flex-col gap-2">
            {shown.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 rounded-lg bg-card p-4 ring-1 ring-border">
                <span className="flex flex-wrap justify-between gap-x-4 font-bold">
                  <span>{p.caregivers?.profiles?.full_name ?? "Caregiver"}</span>
                  <span className="tabular-nums">{formatNaira(releasable(p))}</span>
                </span>
                <span className="text-base text-muted-foreground">
                  {describe(p)}. {p.hold_reason ?? "The transfer failed."}{" "}
                  <Link href={`/admin/bookings/${p.booking_id}`} className="underline underline-offset-4">
                    Booking
                  </Link>
                </span>
                <RetryPayout payoutId={p.id} />
              </li>
            ))}
          </ul>
        ) : (
          <>
            <RowHead cols={COLS}>
              <span>Caregiver</span>
              <span>Booking</span>
              <span>{tab === "released" ? "Paid" : tab === "on_hold" ? "Held" : "Due"}</span>
              <span className="text-right">Amount</span>
            </RowHead>
            <RowList>
              {shown.map((p) => (
                <Row key={p.id} href={`/admin/bookings/${p.booking_id}`} cols={COLS}>
                  <span className="min-w-0 font-bold">{p.caregivers?.profiles?.full_name ?? "Caregiver"}</span>
                  <span className="min-w-0 text-muted-foreground">{describe(p)}</span>
                  <span className="text-muted-foreground">
                    {tab === "on_hold"
                      ? `${formatNaira(p.held_kobo)} held for an open issue${p.released_kobo ? `, ${formatNaira(p.released_kobo)} already paid` : ""}`
                      : tab === "released"
                        ? p.released_at ? lagosDateTime(p.released_at) : "Paid"
                        : p.eligible_at
                          ? lagosDateTime(p.eligible_at)
                          : "24 hours after the last check-out"}
                  </span>
                  <span className="font-bold tabular-nums lg:text-right">{formatNaira(tab === "released" ? p.released_kobo : p.amount_kobo)}</span>
                </Row>
              ))}
            </RowList>
            {tab === "released" && <Pager path="/admin/payouts" params={{ tab }} page={pg.page} size={pg.size} total={paid.count ?? 0} noun="payouts" />}
          </>
        )}
      </div>
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,1.4fr)_8rem]"
