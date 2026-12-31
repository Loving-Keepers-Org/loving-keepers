import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { PayoutQueue, RetryPayout, type QueueRow } from "@/components/admin/money-controls"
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

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { tab: raw } = await searchParams
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : "due"
  const supabase = await createClient()
  // Bring completions and due dates up to the minute before showing the queue.
  await supabase.rpc("refresh_payout_queue")

  const [{ data: rows, error }, { data: mode }] = await Promise.all([
    supabase
      .from("payouts")
      .select(
        "id, booking_id, status, amount_kobo, held_kobo, released_kobo, eligible_at, released_at, hold_reason, bookings(start_at, status, care_recipients(name), booking_requests(services(name))), caregivers(profiles!caregivers_profile_id_fkey(full_name))",
      )
      .order("eligible_at", { ascending: true, nullsFirst: false })
      .limit(500),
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
    released: all.filter((p) => p.status === "released").reverse().slice(0, 100),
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
      <AdminNav current="payouts" />
      <h1 className="text-3xl">Caregiver payouts</h1>
      {automatic && (
        <p className="mt-2 text-muted-foreground">
          Payouts are sent automatically from the Loving Keepers Paystack balance once they are due. A failed transfer shows under Failed.
        </p>
      )}
      <nav aria-label="Payout status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={`/admin/payouts?tab=${t.key}`}
                aria-current={t.key === tab ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  t.key === tab ? "border-foreground bg-foreground text-background" : "border-input bg-surface hover:bg-mist",
                )}
              >
                {t.label}
                <span className="font-normal">({groups[t.key].length})</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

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
          <ul className="flex flex-col gap-2">
            {shown.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/bookings/${p.booking_id}`}
                  className="flex flex-col gap-1 rounded-lg bg-card p-4 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <span className="flex flex-wrap justify-between gap-x-4 font-bold">
                    <span>{p.caregivers?.profiles?.full_name ?? "Caregiver"}</span>
                    <span className="tabular-nums">{formatNaira(tab === "released" ? p.released_kobo : p.amount_kobo)}</span>
                  </span>
                  <span className="text-base text-muted-foreground">
                    {describe(p)}.{" "}
                    {tab === "on_hold"
                      ? `${formatNaira(p.held_kobo)} held for an open issue${p.released_kobo ? `, ${formatNaira(p.released_kobo)} already paid` : ""}`
                      : tab === "released"
                        ? `Paid ${p.released_at ? lagosDateTime(p.released_at) : ""}`
                        : p.eligible_at
                          ? `Due ${lagosDateTime(p.eligible_at)}`
                          : "Due 24 hours after the last check-out"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
