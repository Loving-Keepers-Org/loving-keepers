import type { Metadata } from "next"
import { IncidentReportView, VisitLogView } from "@/components/shift/visit-record"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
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
  issue_raised: "A coordinator is looking into the issue you raised and will contact you. The caregiver is paid only the part that is not disputed until it is decided.",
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

  return (
    <>
      <Link href={`/family/requests/${b.request_id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to the request
      </Link>
      <h1 className="mt-2 text-3xl">
        {view.serviceName} for {view.recipientName}
      </h1>

      <div className="mt-8 flex flex-col gap-8">
        {watching && <PaymentWatcher />}
        {!awaiting && paying === "1" && b.status === "confirmed" && <FormMessage tone="info">Payment received. Your booking is confirmed.</FormMessage>}

        <Panel title={BOOKING_STATUS_LABEL[b.status]}>
          <p>{NEXT_STEP[b.status]}</p>
        </Panel>

        {caregiver && (
          <Panel title="Your caregiver">
            <div className="flex items-start gap-4">
              <PersonAvatar name={caregiver.firstName} photoUrl={caregiver.photoUrl} size={72} />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-xl font-bold">{caregiver.fullName ?? caregiver.firstName}</p>
                {caregiver.phone ? (
                  <a href={`tel:${caregiver.phone}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    Call {caregiver.phone}
                  </a>
                ) : (
                  <p className="text-base text-muted-foreground">Surname and phone number appear here once you have paid.</p>
                )}
              </div>
            </div>
          </Panel>
        )}

        <Panel title="When">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <dt className="font-bold">Starts</dt>
            <dd>{lagosDateTime(b.start_at)}</dd>
            <dt className="font-bold">Ends</dt>
            <dd>{lagosDateTime(b.end_at)}</dd>
          </dl>
        </Panel>

        <Panel title="Price">
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-3">
            <Line label="Care" kobo={b.service_kobo} />
            <Line label="Transport" kobo={b.transport_kobo} />
            <Line label="Care assessment" kobo={b.assessment_fee_kobo} />
            <Line label="Care assessment credit" kobo={b.assessment_credit_kobo} minus />
            {!awaiting && confirming && (
              <>
                <Line label="Payment and protection fee" kobo={confirming.fee_kobo} />
                <dt className="font-bold">Total paid</dt>
                <dd className="text-right font-bold tabular-nums">{formatNaira(confirming.amount_kobo)}</dd>
              </>
            )}
          </dl>
          {awaiting && !watching && (
            <div className="mt-6">
              <PayPanel bookingId={b.id} options={options} defaultInternational={view.isDiaspora} />
            </div>
          )}
          {watching && (
            <Link href={`/family/bookings/${b.id}`} className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4">
              Payment did not go through? Try again
            </Link>
          )}
        </Panel>

        {(b.status === "review_window" || b.status === "issue_raised") &&
          (b.status !== "review_window" || !b.review_window_ends_at || new Date(b.review_window_ends_at) > new Date()) && (
            <Panel title={b.status === "issue_raised" ? "Anything else wrong?" : "How did it go?"}>
              {b.status === "review_window" && b.review_window_ends_at && (
                <p className="mb-4">
                  You have until {lagosDateTime(b.review_window_ends_at)}. If we do not hear from you, the booking completes and the caregiver is paid.
                </p>
              )}
              <ReviewWindow bookingId={b.id} canConfirm={b.status === "review_window"} careText={formatNaira(b.service_kobo)} />
            </Panel>
          )}

        {view.issues.length > 0 && (
          <Panel title="Issues you raised">
            <ul className="flex flex-col gap-4">
              {view.issues.map((i) => (
                <li key={i.issue_id}>
                  <span className="font-bold">
                    {i.type === "dispute" ? `Dispute over ${formatNaira(i.disputed_kobo)}` : "Complaint"},{" "}
                    {i.status === "resolved" || i.status === "closed" ? "decided" : "being looked into"}
                  </span>
                  <span className="block whitespace-pre-line text-muted-foreground">{i.description}</span>
                  {i.outcome && <span className="mt-1 block">Decision: {i.outcome}</span>}
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {b.status === "completed" && caregiver && (
          <Panel title={view.review ? "Your rating" : `Rate ${caregiver.firstName}`}>
            {view.review ? (
              <p>
                {view.review.rating} out of 5{view.review.comment ? `: ${view.review.comment}` : ""}. Thank you.
              </p>
            ) : (
              <ReviewForm bookingId={b.id} caregiverFirstName={caregiver.firstName} />
            )}
          </Panel>
        )}

        {view.visits.length > 0 && (
          <Panel title="Visits">
            <ul className="flex flex-col gap-3">
              {view.visits.map((v) => (
                <li key={v.id}>
                  <span className="font-bold">
                    {v.check_in_at ? `Arrived ${lagosDateTime(v.check_in_at)}` : "Not arrived yet"}
                    {v.check_out_at ? `, left ${lagosDateTime(v.check_out_at)}` : v.check_in_at ? ", still there" : ""}
                  </span>
                  {(() => {
                    const log = view.visitLogs.find((l) => l.visit_id === v.id)
                    if (log) return <VisitLogView log={log} recipientFirstName={view.recipientName.split(" ")[0]} />
                    return v.caregiver_note ? <span className="block whitespace-pre-line text-muted-foreground">{v.caregiver_note}</span> : null
                  })()}
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {view.incidentReports.length > 0 && (
          <Panel title="Incident reports">
            <p className="mb-4 text-muted-foreground">
              Written by {caregiver?.firstName ?? "the caregiver"} at the time. A coordinator follows up on every report. Call them if you have questions.
            </p>
            <ul className="flex flex-col gap-6">
              {view.incidentReports.map((r) => (
                <li key={r.issue_id}>
                  <IncidentReportView report={r} />
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {live && (
          <Panel title="If something goes wrong">
            <p className="mb-4 text-muted-foreground">
              The emergency button alerts our coordinators and {view.recipientName}&apos;s emergency contact. Report a problem for anything a
              coordinator should look into.
            </p>
            <AlertButtons bookingId={b.id} side="family" emergencyNumber={view.emergencyNumber} coordinatorPhone={view.coordinatorPhone} />
          </Panel>
        )}

        {(paid.length > 0 || refunds.length > 0) && (
          <Panel title="Payments and refunds">
            <ul className="flex flex-col gap-3">
              {paid.map((p) => (
                <li key={p.id}>
                  {formatNaira(p.amount_kobo)}, {PAYMENT_STATUS_LABEL[p.status].toLowerCase()}
                  {p.paid_at ? ` on ${lagosDateTime(p.paid_at)}` : ""}. Reference {p.paystack_reference}
                </li>
              ))}
              {refunds.map((r) => (
                <li key={r.id}>
                  Refund of {formatNaira(r.amount_kobo)}: {REFUND_STATUS_LABEL[r.status].toLowerCase()}. Card refunds usually reach you within 5 to 10 working days.
                </li>
              ))}
            </ul>
            {confirming && (
              <Link href={`/family/bookings/${b.id}/receipt`} className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">
                View receipt
              </Link>
            )}
          </Panel>
        )}

        {awaiting && !watching && caregiver && <ReleaseBooking bookingId={b.id} firstName={caregiver.firstName} />}
      </div>
    </>
  )
}
