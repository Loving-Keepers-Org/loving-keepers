import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Your earnings | Loving Keepers" }

const PAYOUT = {
  pending: "Due 24 hours after your last check-out",
  eligible: "Due to you",
  on_hold: "Part held while a coordinator looks into an issue",
  released: "Paid",
  failed: "Payment failed: a coordinator is fixing it",
} as const

export default async function EarningsPage() {
  const { caregiver, supabase } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")
  const [{ data: rows, error }, { data: reviews }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, start_at, status, service_kobo, commission_kobo, commission_bps, caregiver_net_kobo, booking_requests(services(name)), payouts(status, amount_kobo, held_kobo, released_kobo, eligible_at, released_at)")
      .eq("caregiver_id", caregiver.id)
      .neq("status", "awaiting_payment")
      .order("start_at", { ascending: false })
      .limit(100),
    supabase.rpc("my_reviews"),
  ])
  const list = (rows ?? []).flatMap((b) => (b.payouts ? [{ ...b, p: b.payouts }] : []))
  const paid = list.reduce((t, b) => t + b.p.released_kobo, 0)
  const owed = list.reduce((t, b) => (b.p.status !== "released" && b.p.status !== "failed" ? t + b.p.amount_kobo - b.p.released_kobo : t), 0)
  const rated = reviews ?? []
  const avg = rated.length ? (rated.reduce((t, r) => t + r.rating, 0) / rated.length).toFixed(1) : null

  return (
    <>
      <Link href="/caregiver" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">Your earnings</h1>
      <dl className="mt-6 grid grid-cols-2 gap-4">
        <div className="rounded-xl bg-card p-5 ring-1 ring-border">
          <dt className="text-muted-foreground">Paid to you</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNaira(paid)}</dd>
        </div>
        <div className="rounded-xl bg-card p-5 ring-1 ring-border">
          <dt className="text-muted-foreground">Still to come</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatNaira(owed)}</dd>
        </div>
      </dl>

      {error && (
        <p role="alert" className="mt-6 font-bold text-destructive">
          Your earnings could not be loaded. Refresh the page.
        </p>
      )}
      {!error && list.length === 0 && <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">No paid bookings yet.</p>}

      {list.length > 0 && (
        <section aria-labelledby="bookings-heading" className="mt-8">
          <h2 id="bookings-heading" className="text-2xl">
            By booking
          </h2>
          <ul className="mt-4 flex flex-col gap-3">
            {list.map((b) => {
              const p = b.p
              return (
                <li key={b.id} className="rounded-xl bg-card p-5 ring-1 ring-border">
                  <p className="font-bold">
                    {b.booking_requests?.services?.name ?? "Care"}, {lagosDate(b.start_at)}
                  </p>
                  <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
                    <dt>Care price</dt>
                    <dd className="text-right tabular-nums">{formatNaira(b.service_kobo)}</dd>
                    <dt>Loving Keepers commission ({b.commission_bps / 100}%)</dt>
                    <dd className="text-right tabular-nums">−{formatNaira(b.commission_kobo)}</dd>
                    <dt className="font-bold">Your pay</dt>
                    <dd className="text-right font-bold tabular-nums">{formatNaira(p.amount_kobo)}</dd>
                  </dl>
                  <p className="mt-2 text-base text-muted-foreground">
                    {b.status === "cancelled" ? "Booking cancelled. " : ""}
                    {PAYOUT[p.status]}
                    {p.status === "released" && p.released_at ? ` on ${lagosDateTime(p.released_at)}` : ""}
                    {p.status !== "released" && p.released_kobo > 0 ? `. ${formatNaira(p.released_kobo)} paid so far` : ""}
                    {p.amount_kobo !== b.caregiver_net_kobo ? `. Changed from ${formatNaira(b.caregiver_net_kobo)} by a cancellation or issue decision` : ""}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="mt-8">
        <Panel title={avg ? `Rated ${avg} out of 5 by ${rated.length} ${rated.length === 1 ? "family" : "families"}` : "Ratings"}>
          {rated.length === 0 ? (
            <p className="text-muted-foreground">Families can rate you after each completed booking. Ratings appear here.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {rated.slice(0, 20).map((r, i) => (
                <li key={i}>
                  <span className="font-bold">
                    {r.rating} out of 5, {r.service_name}, {lagosDate(r.created_at)}
                  </span>
                  {r.comment && <span className="block">{r.comment}</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
