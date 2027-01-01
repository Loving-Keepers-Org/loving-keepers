import type { Metadata } from "next"
import { Band, Lift } from "@/components/portal/band"
import { redirect } from "next/navigation"
import { ChevronDown, Star, Wallet } from "lucide-react"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Your earnings | Loving Keepers" }

const PAYOUT = {
  pending: "Due 24 hours after your last check-out",
  eligible: "Due to you",
  on_hold: "Part held while our team looks into an issue",
  released: "Paid",
  failed: "Payment failed: our team is fixing it",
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
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" })
  const thisMonth = month.format(new Date())
  const paidThisMonth = list.reduce((t, b) => (b.p.released_at && month.format(new Date(b.p.released_at)) === thisMonth ? t + b.p.released_kobo : t), 0)
  const rated = reviews ?? []
  const avgNum = rated.length ? rated.reduce((t, r) => t + r.rating, 0) / rated.length : null
  const avg = avgNum !== null ? avgNum.toFixed(1) : null

  return (
    <>
      <Band title="Earnings">
        <p className="mt-1 max-w-xl text-white/75">Pay goes to your bank 24 to 48 hours after you check out of your last visit.</p>
      </Band>
      <Lift>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:shadow-[0_12px_30px_rgb(15_58_61/0.14)]">
          <Stat label="Paid to you" value={formatNaira(paid)} strong />
          <Stat label="Still to come" value={formatNaira(owed)} />
          <Stat label={`Paid in ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", month: "long" }).format(new Date())}`} value={formatNaira(paidThisMonth)} />
          <Stat label={rated.length ? `Rating from ${rated.length} ${rated.length === 1 ? "family" : "families"}` : "Rating"} value={avg ? `${avg} / 5` : "None yet"} />
        </dl>

        {error && (
          <p role="alert" className="rounded-2xl bg-surface p-5 font-bold text-destructive ring-1 ring-line">
            Your earnings could not be loaded. Refresh the page.
          </p>
        )}
        {!error && list.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl bg-card p-8 text-center ring-1 ring-line">
            <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
              <Wallet className="size-7" />
            </span>
            <p className="mt-3 text-lg font-bold">No paid bookings yet</p>
            <p className="mt-1 max-w-sm text-muted-foreground">Your pay for each booking appears here once the family has paid.</p>
          </div>
        )}

        {list.length > 0 && (
          <section aria-labelledby="bookings-heading" >
            <h2 id="bookings-heading" className="text-xl">
              By booking
            </h2>
            <ul className="mt-3 flex flex-col divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
              {list.map((b) => {
                const p = b.p
                return (
                  <li key={b.id}>
                    <details className="group">
                      <summary className="flex min-h-16 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
                          <span className="block font-bold">{b.booking_requests?.services?.name ?? "Care"}</span>
                          <span className="block text-base text-muted-foreground">{lagosDate(b.start_at)}</span>
                        </span>
                        <span className="flex w-full items-center gap-3 sm:w-auto">
                          <span className={`mr-auto rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap ${b.status === "cancelled" ? "bg-mist text-muted-foreground" : TONE[p.status]}`}>
                            {b.status === "cancelled" ? "Cancelled" : LABEL[p.status]}
                          </span>
                          <span className="text-lg font-bold tabular-nums">{formatNaira(p.amount_kobo)}</span>
                          <ChevronDown aria-hidden className="size-5 text-muted-foreground transition-transform group-open:rotate-180" />
                        </span>
                      </summary>
                      <div className="px-5 pb-4">
                        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-xl bg-mist p-4">
                          <dt>Care price</dt>
                          <dd className="text-right tabular-nums">{formatNaira(b.service_kobo)}</dd>
                          <dt>Loving Keepers commission ({b.commission_bps / 100}%)</dt>
                          <dd className="text-right tabular-nums">−{formatNaira(b.commission_kobo)}</dd>
                          <dt className="border-t border-line pt-1 font-bold">Your pay</dt>
                          <dd className="border-t border-line pt-1 text-right font-bold tabular-nums">{formatNaira(p.amount_kobo)}</dd>
                        </dl>
                        <p className="mt-2 text-base text-muted-foreground">
                          {PAYOUT[p.status]}
                          {p.status === "released" && p.released_at ? ` on ${lagosDateTime(p.released_at)}` : ""}
                          {p.status !== "released" && p.released_kobo > 0 ? `. ${formatNaira(p.released_kobo)} paid so far` : ""}
                          {p.amount_kobo !== b.caregiver_net_kobo ? `. Changed from ${formatNaira(b.caregiver_net_kobo)} by a cancellation or issue decision` : ""}
                        </p>
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="ratings-heading" className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="ratings-heading" className="text-xl">
              Ratings
            </h2>
            {avgNum !== null && (
              <span className="flex items-center gap-2">
                <Stars value={avgNum} />
                <span className="font-bold">{avg}</span>
              </span>
            )}
          </div>
          {rated.length === 0 ? (
            <p className="mt-2 text-muted-foreground">Families can rate you after each completed booking. Ratings appear here.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-line">
              {rated.slice(0, 20).map((r, i) => (
                <li key={i} className="py-3">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={r.rating} />
                    <span className="text-base text-muted-foreground">
                      {r.service_name}, {lagosDate(r.created_at)}
                    </span>
                  </span>
                  {r.comment && <span className="mt-1 block">“{r.comment}”</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </Lift>
    </>
  )
}

const LABEL = { pending: "Not due yet", eligible: "Due", on_hold: "On hold", released: "Paid", failed: "Failed" } as const
const TONE = { pending: "bg-mist", eligible: "bg-tint-marigold", on_hold: "bg-tint-coral", released: "bg-tint-sky", failed: "bg-tint-coral" } as const

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 sm:p-5 ${strong ? "bg-accent text-white" : "bg-card ring-1 ring-line"}`}>
      <dt className={strong ? "text-white/80" : "text-muted-foreground"}>{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  )
}

function Stars({ value }: { value: number }) {
  return (
    <span className="flex" role="img" aria-label={`${value % 1 ? value.toFixed(1) : value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={`size-5 ${n <= Math.round(value) ? "fill-tint-marigold text-[#b7791f]" : "text-line"}`} />
      ))}
    </span>
  )
}
