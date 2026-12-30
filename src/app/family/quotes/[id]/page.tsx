import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { QuoteAnswer } from "@/components/family/quote-answer"
import { NonClinicalNotice } from "@/components/site/non-clinical-notice"
import { formatTime } from "@/components/ui/pickers"
import { getFamily, getRecipients } from "@/lib/family/data"
import { lagosDate } from "@/lib/dates"
import { applyBps, formatNaira } from "@/lib/money"
import { getPublicRates } from "@/lib/public/rates"
import { QUOTE_STATUS_LABEL, lagosToday, quoteCareDays, quoteShownStatus, weekdaysLabel } from "@/lib/validation/quote"

export const metadata: Metadata = { title: "Your care quote | Loving Keepers" }

const day = (d: string) => lagosDate(`${d}T12:00:00+01:00`)

export default async function FamilyQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, profile } = await getFamily()
  // Row level security shows a quote only to the email it was sent to (or the family that answered it).
  const { data: q } = await supabase
    .from("quotes")
    .select("id, title, description, status, service_code, start_date, end_date, start_time, hours_per_day, weekdays, price_kobo, expires_on, request_id, services(name)")
    .eq("id", id)
    .maybeSingle()
  if (!q) {
    return (
      <>
        <h1 className="text-3xl">We could not find this quote</h1>
        <p className="mt-4 max-w-prose">
          A quote opens only for the email address it was sent to. You are signed in as {profile.email ?? "a different account"}. Sign out and sign
          in with the address the quote email came to, or{" "}
          <Link href="/contact" className="underline underline-offset-4">
            contact us
          </Link>
          .
        </p>
      </>
    )
  }

  const [rates, own, circles, me] = await Promise.all([
    getPublicRates(),
    getRecipients(),
    supabase.rpc("my_care_circles"),
    supabase.from("profiles").select("country").eq("id", profile.id).maybeSingle(),
  ])
  // The same rule the booking uses: a family whose account country is not Nigeria pays the international fee.
  const international = (me.data?.country ?? "NG") !== "NG"
  const feeBps = rates ? (international ? rates.familyFeeBps.international : rates.familyFeeBps.local) : null
  const fee = feeBps === null ? null : applyBps(q.price_kobo, feeBps)
  const shown = quoteShownStatus(q, lagosToday())
  const oneDay = q.start_date === q.end_date
  const days = oneDay ? 1 : quoteCareDays(q.start_date, q.end_date, q.weekdays).length
  const recipients = [
    ...own.map((r) => ({ id: r.id, name: r.name, ready: !!r.consent_recorded_at })),
    ...(circles.data ?? [])
      .filter((c) => c.accepted_at && c.can_manage_bookings && !own.some((r) => r.id === c.care_recipient_id))
      .map((c) => ({ id: c.care_recipient_id, name: c.recipient_name, ready: true })),
  ]

  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">{q.title}</h1>
      <p className="mt-2 text-lg">
        Your quote for {q.services?.name.toLowerCase() ?? "care"} · <span className="font-bold">{shown === "sent" ? `Open until ${day(q.expires_on)}` : QUOTE_STATUS_LABEL[shown]}</span>
      </p>

      <div className="mt-6 flex flex-col gap-8">
        <Panel title="What we will arrange">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
            <dt className="font-bold">When</dt>
            <dd>
              {oneDay ? day(q.start_date) : `${day(q.start_date)} to ${day(q.end_date)}, ${weekdaysLabel(q.weekdays).toLowerCase()}`}
            </dd>
            <dt className="font-bold">Hours</dt>
            <dd>
              From {formatTime(q.start_time.slice(0, 5))}, {Number(q.hours_per_day)} hours{oneDay ? "" : " each day"} ({days} care {days === 1 ? "day" : "days"})
            </dd>
            {q.description && (
              <>
                <dt className="font-bold">Included</dt>
                <dd className="whitespace-pre-line">{q.description}</dd>
              </>
            )}
          </dl>
        </Panel>

        <Panel title="Price">
          <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-2">
            <dt>Care</dt>
            <dd className="text-right">{formatNaira(q.price_kobo)}</dd>
            {fee !== null && (
              <>
                <dt>Booking fee ({feeBps! / 100}%)</dt>
                <dd className="text-right">{formatNaira(fee)}</dd>
                <dt className="font-bold">Total</dt>
                <dd className="text-right font-bold">{formatNaira(q.price_kobo + fee)}</dd>
              </>
            )}
          </dl>
          <p className="mt-4 max-w-prose text-muted-foreground">
            You pay nothing now. After you accept, a coordinator matches you with checked caregivers, and you pay when you choose one.
            {rates?.careAssessmentFeeKobo
              ? ` For a first booking from abroad, or for special needs support, a one-off care assessment fee of ${formatNaira(rates.careAssessmentFeeKobo)} is added.`
              : ""}
          </p>
        </Panel>

        <Panel title={shown === "sent" ? "Your answer" : "This quote"}>
          {shown === "sent" ? (
            <QuoteAnswer quoteId={q.id} recipients={recipients} />
          ) : shown === "accepted" ? (
            <p>
              You accepted this quote.{" "}
              {q.request_id && (
                <Link href={`/family/requests/${q.request_id}`} className="font-bold underline underline-offset-4">
                  See your care request
                </Link>
              )}
            </p>
          ) : (
            <p>
              {shown === "expired"
                ? "This quote has expired."
                : shown === "declined"
                  ? "You declined this quote."
                  : "We withdrew this quote."}{" "}
              If you still need care,{" "}
              <Link href="/contact?reason=quote" className="underline underline-offset-4">
                ask us for a new quote
              </Link>
              .
            </p>
          )}
        </Panel>
        <NonClinicalNotice />
      </div>
    </>
  )
}
