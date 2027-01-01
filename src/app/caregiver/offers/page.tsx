import type { Metadata } from "next"
import { Band, Lift } from "@/components/portal/band"
import { redirect } from "next/navigation"
import { CalendarDays, Car, ChevronDown, Clock, Inbox, MapPin, Phone, Repeat, User, type LucideIcon } from "lucide-react"
import { OfferAnswer } from "@/components/shift/offer-card"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { AGE_BAND_LABEL, WEEKDAYS } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Your offers | Loving Keepers" }

const STATUS = { sent: "Waiting for your answer", accepted: "Accepted", declined: "Declined", expired: "Closed" } as const

export default async function OffersPage() {
  const { caregiver, supabase } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")
  const { data: offers, error } = await supabase.rpc("my_offers")
  const open = (offers ?? []).filter((o) => o.status === "sent")
  const past = (offers ?? []).filter((o) => o.status !== "sent").slice(0, 20)

  const now = Date.now()

  return (
    <>
      <Band title="Offers">
        <p className="mt-1 text-white/75">{open.length ? `${open.length} waiting for your answer` : "Nothing waiting for your answer"}</p>
      </Band>
      <Lift>
        {error && (
          <p role="alert" className="rounded-2xl bg-surface p-5 font-bold text-destructive ring-1 ring-line">
            Your offers could not be loaded. Refresh the page.
          </p>
        )}
        {!error && open.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl bg-card p-8 text-center ring-1 ring-line">
            <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
              <Inbox className="size-7" />
            </span>
            <p className="mt-3 text-lg font-bold">No new offers</p>
            <p className="mt-1 max-w-sm text-muted-foreground">When a family chooses you, the offer appears here and we send you a message.</p>
          </div>
        )}

        <ul className="flex flex-col gap-6">
          {open.map((o) => {
            const days = o.weekdays ? WEEKDAYS.filter((d) => o.weekdays!.includes(d.value)).map((d) => d.label.slice(0, 3)) : []
            const left = o.expires_at ? new Date(o.expires_at).getTime() - now : null
            const soon = left !== null && left < 2 * 3600_000
            return (
              <li key={o.offer_id} className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
                <div className="flex flex-wrap items-start justify-between gap-3 bg-tint-sky/60 p-5 sm:p-6">
                  <div className="min-w-0">
                    <h2 className="text-xl">{o.service_name}</h2>
                    {o.area_name && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
                        <MapPin aria-hidden className="size-4" />
                        {o.area_name}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Your pay</p>
                    <p className="text-3xl font-bold tabular-nums">{formatNaira(o.pay_kobo)}</p>
                  </div>
                  <p className={`w-full rounded-full px-3 py-1 text-center font-bold sm:w-auto ${soon ? "bg-destructive text-white" : "bg-surface"}`}>
                    <Clock aria-hidden className="mr-1.5 inline size-4 align-[-2px]" />
                    {left === null ? "Answer before it starts" : left <= 0 ? "Closing now" : `${until(left)} left to answer`}
                    <span className="sr-only">, by {o.expires_at ? lagosDateTime(o.expires_at) : "the start"}</span>
                  </p>
                </div>

                <div className="flex flex-col gap-5 p-5 sm:p-6">
                  <ul className="flex flex-col gap-3">
                    <Fact icon={CalendarDays} label="When">
                      {lagosDateTime(o.start_at)} to {lagosDateTime(o.end_at)}
                    </Fact>
                    <Fact icon={Repeat} label="Visits">
                      {o.visits === 1 ? `One visit of ${Number(o.hours_per_visit)} hours` : `${o.visits} visits of ${Number(o.hours_per_visit)} hours${days.length ? `, ${days.join(", ")}` : ""}`}
                    </Fact>
                    <Fact icon={User} label="Who">
                      {AGE_BAND_LABEL[o.age_band]}. Name and address are shown once the family has paid.
                    </Fact>
                    <Fact icon={Car} label="Transport">
                      {o.transport_at_cost
                        ? "Transport during the visit is paid by the family at cost."
                        : o.transport_kobo > 0
                          ? `${formatNaira(o.transport_kobo)} transport is paid on top.`
                          : "Getting there is your own arrangement."}
                    </Fact>
                  </ul>

                  <div className="flex flex-col divide-y divide-line rounded-xl ring-1 ring-line">
                    <More title="Duties">{o.duties || "Our team will go through them with you."}</More>
                    <More title="If it is cancelled">{o.cancellation_terms}</More>
                    <More title="Questions">
                      {o.coordinator_phone ? (
                        <a href={`tel:${o.coordinator_phone}`} className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4">
                          <Phone aria-hidden className="size-4" />
                          Call our team on {o.coordinator_phone}
                        </a>
                      ) : (
                        "Reply to the message we sent you and our team will call."
                      )}
                    </More>
                  </div>

                  <OfferAnswer offerId={o.offer_id} />
                </div>
              </li>
            )
          })}
        </ul>

        {past.length > 0 && (
          <section aria-labelledby="past-heading" className="mt-10">
            <h2 id="past-heading" className="text-xl">
              Earlier offers
            </h2>
            <ul className="mt-3 flex flex-col divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
              {past.map((o) => (
                <li key={o.offer_id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0">
                    <span className="block font-bold">{o.service_name}</span>
                    <span className="block text-base text-muted-foreground">
                      {lagosDateTime(o.start_at)}
                      {o.decline_reason ? ` · ${o.decline_reason}` : ""}
                      {o.status === "accepted" && o.booking_status === "awaiting_payment" ? " · Waiting for the family to pay" : ""}
                    </span>
                  </span>
                  <span className={`self-start rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap sm:self-center ${TONE[o.status]}`}>{STATUS[o.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Lift>
    </>
  )
}

const TONE = { sent: "bg-tint-marigold", accepted: "bg-tint-sky", declined: "bg-mist text-muted-foreground", expired: "bg-mist text-muted-foreground" } as const

/** "3 h 20 min", "2 days". */
function until(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return `${h} h${min % 60 ? ` ${min % 60} min` : ""}`
  return `${Math.floor(h / 24)} days`
}

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-mist">
        <Icon className="size-5" />
      </span>
      <span>
        <span className="block text-sm font-bold tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className="block">{children}</span>
      </span>
    </li>
  )
}

function More({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4 whitespace-pre-line">{children}</div>
    </details>
  )
}
