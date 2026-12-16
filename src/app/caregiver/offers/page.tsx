import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { OfferAnswer } from "@/components/shift/offer-card"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { AGE_BAND_LABEL, WEEKDAYS } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Your offers | Loving Keepers" }

const STATUS = { sent: "Waiting for your answer", accepted: "You accepted", declined: "You declined", expired: "Closed" } as const

export default async function OffersPage() {
  const { caregiver, supabase } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")
  const { data: offers, error } = await supabase.rpc("my_offers")
  const open = (offers ?? []).filter((o) => o.status === "sent")
  const past = (offers ?? []).filter((o) => o.status !== "sent").slice(0, 20)

  return (
    <>
      <Link href="/caregiver" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">Your offers</h1>
      {error && (
        <p role="alert" className="mt-6 font-bold text-destructive">
          Your offers could not be loaded. Refresh the page.
        </p>
      )}
      {!error && open.length === 0 && (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">
          No new offers. When a family chooses you, the offer appears here and we send you a message.
        </p>
      )}

      <ul className="mt-6 flex flex-col gap-6">
        {open.map((o) => {
          const days = o.weekdays ? WEEKDAYS.filter((d) => o.weekdays!.includes(d.value)).map((d) => d.label) : []
          return (
            <li key={o.offer_id} className="flex flex-col gap-5 rounded-xl bg-card p-5 ring-1 ring-border sm:p-6">
              <div>
                <h2 className="text-2xl">
                  {o.service_name}
                  {o.area_name ? ` in ${o.area_name}` : ""}
                </h2>
                <p className="mt-1 text-muted-foreground">Answer by {o.expires_at ? lagosDateTime(o.expires_at) : "the start"}.</p>
              </div>
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
                <dt className="font-bold">Your pay</dt>
                <dd className="text-xl font-bold">{formatNaira(o.pay_kobo)}</dd>
                <dt className="font-bold">When</dt>
                <dd>
                  {lagosDateTime(o.start_at)} to {lagosDateTime(o.end_at)}
                  <span className="block text-muted-foreground">
                    {o.visits === 1
                      ? `One visit of ${Number(o.hours_per_visit)} hours`
                      : `${o.visits} visits of ${Number(o.hours_per_visit)} hours${days.length ? `, on ${days.join(", ")}` : ""}`}
                  </span>
                </dd>
                <dt className="font-bold">Who</dt>
                <dd>{AGE_BAND_LABEL[o.age_band]}. Name and address are shown once the family has paid.</dd>
                <dt className="font-bold">Duties</dt>
                <dd className="whitespace-pre-line">{o.duties || "The coordinator will go through them with you."}</dd>
                <dt className="font-bold">Transport</dt>
                <dd>
                  {o.transport_at_cost
                    ? "Transport during the visit is paid by the family at cost."
                    : o.transport_kobo > 0
                      ? `${formatNaira(o.transport_kobo)} transport is paid on top.`
                      : "Getting there is your own arrangement and is not paid separately."}
                </dd>
                <dt className="font-bold">If it is cancelled</dt>
                <dd>{o.cancellation_terms}</dd>
                <dt className="font-bold">Questions</dt>
                <dd>
                  {o.coordinator_phone ? (
                    <a href={`tel:${o.coordinator_phone}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                      Call the coordinator on {o.coordinator_phone}
                    </a>
                  ) : (
                    "Reply to the message we sent you and a coordinator will call."
                  )}
                </dd>
              </dl>
              <OfferAnswer offerId={o.offer_id} />
            </li>
          )
        })}
      </ul>

      {past.length > 0 && (
        <section aria-labelledby="past-heading" className="mt-10">
          <h2 id="past-heading" className="text-2xl">
            Earlier offers
          </h2>
          <ul className="mt-4 flex flex-col gap-2">
            {past.map((o) => (
              <li key={o.offer_id} className="rounded-md bg-mist px-3 py-2.5">
                <span className="font-bold">
                  {o.service_name}, {lagosDateTime(o.start_at)}
                </span>
                <span className="block text-base text-muted-foreground">
                  {STATUS[o.status]}
                  {o.decline_reason ? `: ${o.decline_reason}` : ""}
                  {o.status === "accepted" && o.booking_status === "awaiting_payment" ? ". Waiting for the family to pay." : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
