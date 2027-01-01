import type { Metadata } from "next"
import { IncidentReportView, VisitLogView } from "@/components/shift/visit-record"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CalendarCheck, CalendarDays, CreditCard, FileText, FileWarning, MessageSquareHeart, Phone, Receipt, ShieldAlert, Star, UserRound } from "lucide-react"
import { BackLink, Card, Fact, Facts, Hero, PageTitle, Pill, TwoCol } from "@/components/family/page-ui"
import { PersonAvatar } from "@/components/brand/person-avatar"
import { PayPanel, PaymentWatcher, ReleaseBooking, type PayOption } from "@/components/family/booking-actions"
import { AlertButtons } from "@/components/shift/alert-buttons"
import { ReviewForm, ReviewWindow } from "@/components/family/after-care"
import { FormMessage } from "@/components/ui/field"
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL, REFUND_STATUS_LABEL, getBookingView } from "@/lib/family/booking"
import { lagosDateTime } from "@/lib/dates"
import { applyBps, formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Your booking | Loving Keepers" }

const NEXT_STEP: Record<keyof typeof BOOKING_STATUS_LABEL, string> = {
  awaiting_payment: "Pay to confirm the booking. Your caregiver's surname and phone number are shared once payment is confirmed.",
  confirmed: "Your caregiver is booked. They check in and out at each visit, and you can see it here.",
  in_progress: "Care has started.",
  review_window: "Care has finished. Tell us it went well, or what was wrong, before the time below runs out.",
  issue_raised: "Our team is looking into the issue you raised and will contact you. The caregiver is paid only the part that is not disputed until it is decided.",
  completed: "This booking is complete. Thank you.",
  cancelled: "This booking was cancelled. Any refund is shown below.",
}

function Line({ label, kobo, minus = false }: { label: string; kobo: number; minus?: boolean }) {
  if (!kobo) return null
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">
        {minus ? "−" : ""}
        {formatNaira(kobo)}
      </dd>
    </>
  )
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ paying?: string }>
}) {
  const [{ id }, { paying }] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const view = await getBookingView(id)
  if (!view) notFound()
  const { booking: b, caregiver, payments } = view
  const awaiting = b.status === "awaiting_payment"
  const base = b.service_kobo + b.transport_kobo + b.assessment_fee_kobo - b.assessment_credit_kobo

  const options: PayOption[] = [
    { international: false, label: "In Nigeria", hint: "A Nigerian card, bank transfer or USSD.", bps: view.feeBps.local },
    { international: true, label: "Outside Nigeria", hint: "A card issued in another country.", bps: view.feeBps.international },
  ].map(({ bps, ...o }) => {
    const fee = applyBps(b.service_kobo, bps)
    return { ...o, feeText: formatNaira(fee), totalText: formatNaira(base + fee) }
  })

  const paid = payments.filter((p) => p.status !== "failed")
  const confirming = paid.find((p) => p.confirms_booking) ?? paid[0]
  const refunds = payments.flatMap((p) => p.refunds)
  const watching = awaiting && paying === "1"
  const live = ["confirmed", "in_progress", "review_window", "issue_raised"].includes(b.status)

  const act = awaiting || b.status === "review_window"
  const priceCard = (
    <Card title={awaiting ? "Price and payment" : "Price"} icon={Receipt}>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2">
        <Line label="Care" kobo={b.service_kobo} />
        <Line label="Transport" kobo={b.transport_kobo} />
        <Line label="Care assessment" kobo={b.assessment_fee_kobo} />
        <Line label="Care assessment credit" kobo={b.assessment_credit_kobo} minus />
        {!awaiting && confirming && (
          <>
            <Line label="Payment and protection fee" kobo={confirming.fee_kobo} />
            <dt className="border-t border-line pt-2 font-bold">Total paid</dt>
            <dd className="border-t border-line pt-2 text-right text-lg font-bold tabular-nums">{formatNaira(confirming.amount_kobo)}</dd>
          </>
        )}
      </dl>
      {awaiting && !watching && (
        <div className="mt-6">
          <PayPanel bookingId={b.id} options={options} defaultInternational={view.isDiaspora} />
        </div>
      )}
      {watching && (
        <Link href={`/account/bookings/${b.id}`} className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4">
          Payment did not go through? Try again
        </Link>
      )}
    </Card>
  )

  return (
    <>
      <BackLink href={`/account/requests/${b.request_id}`}>The request</BackLink>
      <PageTitle
        eyebrow="Booking"
        title={`${view.serviceName} for ${view.recipientName}`}
        badge={<Pill tone={act ? "act" : b.status === "issue_raised" ? "bad" : b.status === "completed" || b.status === "cancelled" ? "quiet" : "ok"}>{BOOKING_STATUS_LABEL[b.status]}</Pill>}
      />

      <TwoCol
        main={
          <>
            {watching && <PaymentWatcher />}
            {!awaiting && paying === "1" && b.status === "confirmed" && <FormMessage tone="info">Payment received. Your booking is confirmed.</FormMessage>}

            <Hero eyebrow="What happens next" title={BOOKING_STATUS_LABEL[b.status]} tone={act ? "act" : "calm"}>
              <p>{NEXT_STEP[b.status]}</p>
            </Hero>

            {awaiting && priceCard}

            {caregiver && (
              <Card title="Your caregiver" icon={UserRound}>
                <div className="flex items-center gap-4">
                  <PersonAvatar name={caregiver.firstName} photoUrl={caregiver.photoUrl} size={72} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-xl font-bold">{caregiver.fullName ?? caregiver.firstName}</p>
                    {caregiver.phone ? (
                      <a href={`tel:${caregiver.phone}`} className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-mist px-4 font-bold hover:bg-line">
                        <Phone aria-hidden className="size-4" />
                        Call {caregiver.phone}
                      </a>
                    ) : (
                      <p className="text-base text-muted-foreground">Surname and phone number appear here once you have paid.</p>
                    )}
                  </div>
                </div>
              </Card>
            )}

            {(b.status === "review_window" || b.status === "issue_raised") &&
              (b.status !== "review_window" || !b.review_window_ends_at || new Date(b.review_window_ends_at) > new Date()) && (
                <Card title={b.status === "issue_raised" ? "Anything else wrong?" : "How did it go?"} icon={MessageSquareHeart} className={b.status === "review_window" ? "ring-2 ring-accent" : undefined}>
                  {b.status === "review_window" && b.review_window_ends_at && (
                    <p className="mb-4">You have until {lagosDateTime(b.review_window_ends_at)}. If we do not hear from you, the booking completes and the caregiver is paid.</p>
                  )}
                  <ReviewWindow bookingId={b.id} canConfirm={b.status === "review_window"} careText={formatNaira(b.service_kobo)} />
                </Card>
              )}

            {b.status === "completed" && caregiver && (
              <Card title={view.review ? "Your rating" : `Rate ${caregiver.firstName}`} icon={Star}>
                {view.review ? (
                  <p>
                    {view.review.rating} out of 5{view.review.comment ? `: ${view.review.comment}` : ""}. Thank you.
                  </p>
                ) : (
                  <ReviewForm bookingId={b.id} caregiverFirstName={caregiver.firstName} />
                )}
              </Card>
            )}

            {view.issues.length > 0 && (
              <Card title="Issues you raised" icon={ShieldAlert}>
                <ul className="flex flex-col divide-y divide-line">
                  {view.issues.map((i) => (
                    <li key={i.issue_id} className="py-3 first:pt-0 last:pb-0">
                      <span className="flex flex-wrap items-center gap-2 font-bold">
                        {i.type === "dispute" ? `Dispute over ${formatNaira(i.disputed_kobo)}` : "Complaint"}
                        <Pill tone={i.status === "resolved" || i.status === "closed" ? "quiet" : "warn"}>{i.status === "resolved" || i.status === "closed" ? "Decided" : "Being looked into"}</Pill>
                      </span>
                      <span className="mt-1 block whitespace-pre-line text-muted-foreground">{i.description}</span>
                      {i.outcome && <span className="mt-1 block">Decision: {i.outcome}</span>}
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {view.visits.length > 0 && (
              <Card title="Visits" icon={CalendarCheck}>
                <ul className="flex flex-col divide-y divide-line">
                  {view.visits.map((v) => (
                    <li key={v.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                      <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${v.check_out_at ? "bg-accent" : v.check_in_at ? "animate-pulse bg-accent" : "bg-line"}`} />
                      <span className="min-w-0">
                        <span className="font-bold">
                          {v.check_in_at ? `Arrived ${lagosDateTime(v.check_in_at)}` : "Not arrived yet"}
                          {v.check_out_at ? `, left ${lagosDateTime(v.check_out_at)}` : v.check_in_at ? ", still there" : ""}
                        </span>
                        {(() => {
                          const log = view.visitLogs.find((l) => l.visit_id === v.id)
                          if (log) return <VisitLogView log={log} recipientFirstName={view.recipientName.split(" ")[0]} />
                          return v.caregiver_note ? <span className="block whitespace-pre-line text-muted-foreground">{v.caregiver_note}</span> : null
                        })()}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {view.incidentReports.length > 0 && (
              <Card title="Incident reports" icon={FileWarning}>
                <p className="mb-4 text-muted-foreground">Written by {caregiver?.firstName ?? "the caregiver"} at the time. Our team follows up on every report. Call us if you have questions.</p>
                <ul className="flex flex-col gap-6">
                  {view.incidentReports.map((r) => (
                    <li key={r.issue_id}>
                      <IncidentReportView report={r} />
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {awaiting && !watching && caregiver && <ReleaseBooking bookingId={b.id} firstName={caregiver.firstName} />}
          </>
        }
        side={
          <>
            <Card title="When" icon={CalendarDays}>
              <Facts>
                <Fact label="Starts">{lagosDateTime(b.start_at)}</Fact>
                <Fact label="Ends">{lagosDateTime(b.end_at)}</Fact>
              </Facts>
            </Card>

            {!awaiting && priceCard}

            {live && (
              <section className="rounded-2xl bg-tint-coral/40 p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-xl">
                  <ShieldAlert aria-hidden className="size-5" />
                  If something goes wrong
                </h2>
                <p className="mt-2 mb-4 text-base">The emergency button alerts our team and {view.recipientName}&apos;s emergency contact. Report a problem for anything our team should look into.</p>
                <AlertButtons bookingId={b.id} side="family" emergencyNumber={view.emergencyNumber} coordinatorPhone={view.coordinatorPhone} />
              </section>
            )}

            {(paid.length > 0 || refunds.length > 0) && (
              <Card title="Payments" icon={CreditCard}>
                <ul className="flex flex-col divide-y divide-line">
                  {paid.map((p) => (
                    <li key={p.id} className="py-2.5 first:pt-0 last:pb-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold tabular-nums">{formatNaira(p.amount_kobo)}</span>
                        <Pill tone={p.status === "paid" ? "ok" : "quiet"}>{PAYMENT_STATUS_LABEL[p.status]}</Pill>
                      </span>
                      <span className="block text-base text-muted-foreground">
                        {p.paid_at ? `${lagosDateTime(p.paid_at)} · ` : ""}Ref {p.paystack_reference}
                      </span>
                    </li>
                  ))}
                  {refunds.map((r) => (
                    <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold tabular-nums">Refund {formatNaira(r.amount_kobo)}</span>
                        <Pill tone="ok">{REFUND_STATUS_LABEL[r.status]}</Pill>
                      </span>
                      <span className="block text-base text-muted-foreground">Card refunds usually reach you within 5 to 10 working days.</span>
                    </li>
                  ))}
                </ul>
                {confirming && (
                  <Link href={`/account/bookings/${b.id}/receipt`} className="mt-4 inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4">
                    <FileText aria-hidden className="size-4" />
                    View receipt
                  </Link>
                )}
              </Card>
            )}
          </>
        }
      />
    </>
  )
}
