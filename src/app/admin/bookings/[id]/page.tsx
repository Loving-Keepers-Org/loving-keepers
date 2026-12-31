import type { Metadata } from "next"
import { IncidentReportView, VisitLogView } from "@/components/shift/visit-record"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { LogIssueForm, ReplaceCaregiverForm } from "@/components/admin/issue-controls"
import { OfferControls, RefundForm, ResolveIssueForm, ReviewVisibility } from "@/components/admin/money-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL, REFUND_STATUS_LABEL } from "@/lib/family/booking"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Booking | Loving Keepers admin" }

const PAYOUT_LABEL = {
  pending: "Not yet due",
  eligible: "Due to the caregiver",
  on_hold: "Part held for a problem",
  released: "Paid to the caregiver",
  failed: "Transfer failed",
} as const

const OFFER_LABEL = { sent: "Waiting for the caregiver", accepted: "Accepted", declined: "Declined", expired: "Closed" } as const

function distanceText(what: string, m: number | null, far: number) {
  if (m === null) return `${what === "In" ? "Checked in" : "checked out"} with no location`
  const d = m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`
  return `${what === "In" ? "Checked in" : "checked out"} ${d} from the home${m > far ? " (further than expected)" : ""}`
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-bold">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const { data: b } = await supabase
    .from("bookings")
    .select(
      "*, care_recipients(name), booking_requests(id, services(name)), family:profiles!bookings_family_profile_id_fkey(full_name, phone, email), caregivers(id, paystack_subaccount_code, profiles!caregivers_profile_id_fkey(full_name, phone))",
    )
    .eq("id", id)
    .maybeSingle()
  if (!b) notFound()

  const [{ data: payments }, { data: payout }, { data: visits }, { data: issues }, { data: mode }, { data: offers }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, paystack_reference, amount_kobo, fee_kobo, international_fee, card_country, channel, status, paid_at, confirms_booking, refunds(id, amount_kobo, status, reason, kind, created_at)")
      .eq("booking_id", id)
      .order("created_at"),
    supabase.from("payouts").select("*").eq("booking_id", id).maybeSingle(),
    supabase
      .from("visits")
      .select("id, slot_start, check_in_at, check_out_at, check_in_distance_m, check_out_distance_m, caregiver_note")
      .eq("booking_id", id)
      .order("check_in_at"),
    supabase.from("issues").select("id, type, severity, status, disputed_kobo, description, created_at, lat, lng, alerts, outcome").eq("booking_id", id).order("created_at"),
    supabase.from("settings").select("value").eq("key", "payment_mode").maybeSingle(),
    supabase.from("offers").select("id, status, expires_at, responded_at, decline_reason, created_at").eq("booking_id", id).order("created_at"),
  ])
  const { data: visitLogs } = await supabase
    .from("visit_logs")
    .select("visit_id, tasks, ate, drank, mood, medicine, changed, change_details, summary, follow_up, had_incident")
    .eq("booking_id", id)
  const { data: incidentReports } = await supabase
    .from("incident_reports")
    .select("issue_id, visit_id, category, occurred_at, location, what_happened, injured, injury_details, action_taken, told, witnesses, created_at")
    .eq("booking_id", id)
  const { data: review } = await supabase.from("reviews").select("id, rating, comment, visible, created_at").eq("booking_id", id).maybeSingle()
  const { data: flagM } = await supabase.from("settings").select("value").eq("key", "check_in_distance_flag_m").maybeSingle()
  const farM = Number(flagM?.value ?? 500)
  const lastOffer = offers?.at(-1)
  const openOffer = lastOffer?.status === "sent" && (!lastOffer.expires_at || new Date(lastOffer.expires_at) > new Date()) ? lastOffer : null
  const canReopen =
    ["awaiting_payment", "confirmed"].includes(b.status) &&
    new Date(b.start_at) > new Date() &&
    !(offers ?? []).some((o) => o.status === "accepted") &&
    !openOffer
  const paid = (payments ?? []).filter((p) => p.status === "paid" || p.status === "partially_refunded" || p.status === "refunded")
  const refundable = paid.some((p) => p.status !== "refunded")
  const split = mode?.value === "split_at_payment"
  const canReplace = ["awaiting_payment", "confirmed"].includes(b.status) && new Date(b.start_at) > new Date() && !!b.booking_requests
  const { data: matches } = canReplace && b.booking_requests ? await supabase.rpc("match_candidates", { p_request_id: b.booking_requests.id }) : { data: [] }
  const candidates = (matches ?? [])
    .filter((m) => m.caregiver_id !== b.caregiver_id)
    .slice(0, 8)
    .map((m) => ({
      id: m.caregiver_id,
      name: m.full_name,
      detail: [
        `${m.distance_km} km away`,
        `${m.years_experience} years`,
        m.review_count ? `${m.rating} out of 5 from ${m.review_count}` : "no ratings yet",
        `${m.completed_count} completed`,
        m.phone,
      ]
        .filter(Boolean)
        .join(" · "),
    }))

  return (
    <>
      <AdminNav current="bookings" />
      <Link href={`/admin/bookings?status=${b.status}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to bookings
      </Link>
      <h1 className="mt-2 text-3xl">
        {b.booking_requests?.services?.name ?? "Care"} for {b.care_recipients?.name ?? "a client"}
      </h1>
      <p className="mt-2 text-lg">{BOOKING_STATUS_LABEL[b.status]}</p>

      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Booking">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <Row label="Family">
              {b.family?.full_name} {b.family?.phone ? `· ${b.family.phone}` : ""} {b.family?.email ? `· ${b.family.email}` : ""}
            </Row>
            <Row label="Caregiver">
              {b.caregivers ? (
                <Link href={`/admin/caregivers/${b.caregivers.id}`} className="underline underline-offset-4">
                  {b.caregivers.profiles?.full_name}
                </Link>
              ) : (
                "None"
              )}
              {b.caregivers?.profiles?.phone ? ` · ${b.caregivers.profiles.phone}` : ""}
            </Row>
            <Row label="Times">
              {lagosDateTime(b.start_at)} to {lagosDateTime(b.end_at)}
            </Row>
            <Row label="Care price">{formatNaira(b.service_kobo)}</Row>
            {b.transport_kobo > 0 && <Row label="Transport">{formatNaira(b.transport_kobo)}</Row>}
            <Row label="Commission">
              {formatNaira(b.commission_kobo)} ({b.commission_bps / 100}%), caregiver gets {formatNaira(b.caregiver_net_kobo)}
            </Row>
            {b.cancelled_at && (
              <Row label="Cancelled">
                {lagosDateTime(b.cancelled_at)}: {b.cancellation_reason}
              </Row>
            )}
            {b.booking_requests && (
              <Row label="Request">
                <Link href={`/admin/requests/${b.booking_requests.id}`} className="underline underline-offset-4">
                  Open the request
                </Link>
              </Row>
            )}
          </dl>
        </Panel>

        <Panel title="Offer to the caregiver">
          {!offers?.length ? (
            <p className="text-muted-foreground">No offer.</p>
          ) : (
            <ul className="mb-4 flex flex-col gap-2">
              {offers.map((o) => {
                const closed = o.status === "sent" && o.expires_at && new Date(o.expires_at) <= new Date()
                return (
                  <li key={o.id}>
                    <span className="font-bold">
                      {closed ? "Closed without an answer" : OFFER_LABEL[o.status]}
                    </span>
                    <span className="block text-base text-muted-foreground">
                      Sent {lagosDateTime(o.created_at)}
                      {o.responded_at ? `, answered ${lagosDateTime(o.responded_at)}` : o.expires_at ? `, closes ${lagosDateTime(o.expires_at)}` : ""}
                      {o.decline_reason ? `. Reason: ${o.decline_reason}` : ""}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {(openOffer || canReopen) && <OfferControls bookingId={b.id} offerId={openOffer?.id ?? null} canReopen={canReopen} />}
          {lastOffer && ["declined", "expired"].includes(lastOffer.status) && b.status !== "cancelled" && (
            <p className="mt-4 text-muted-foreground">
              If the caregiver cannot do it, call the family. If they have paid, cancel and refund below as &quot;The caregiver cancelled&quot;.
            </p>
          )}
        </Panel>

        <Panel title="Payments">
          {!payments?.length ? (
            <p className="text-muted-foreground">The family has not started paying.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left">
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="py-2 pr-4">Reference</th>
                    <th scope="col" className="py-2 pr-4">Amount</th>
                    <th scope="col" className="py-2 pr-4">Status</th>
                    <th scope="col" className="py-2">Card</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-b border-line align-top">
                      <td className="py-2 pr-4 break-all">{p.paystack_reference}</td>
                      <td className="py-2 pr-4 tabular-nums">
                        {formatNaira(p.amount_kobo)}
                        <span className="block text-base text-muted-foreground">
                          fee {formatNaira(p.fee_kobo)} {p.international_fee ? "(outside Nigeria)" : "(Nigeria)"}
                        </span>
                      </td>
                      <td className="py-2 pr-4">
                        {PAYMENT_STATUS_LABEL[p.status]}
                        {p.paid_at && <span className="block text-base text-muted-foreground">{lagosDateTime(p.paid_at)}</span>}
                      </td>
                      <td className="py-2">{[p.channel, p.card_country].filter(Boolean).join(", ") || "Not known"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {paid.flatMap((p) => p.refunds).length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {paid
                .flatMap((p) => p.refunds)
                .map((r) => (
                  <li key={r.id}>
                    Refund {formatNaira(r.amount_kobo)}, {REFUND_STATUS_LABEL[r.status].toLowerCase()} ({r.kind}): {r.reason}
                  </li>
                ))}
            </ul>
          )}
        </Panel>

        <Panel title="Caregiver payout">
          {!payout ? (
            <p className="text-muted-foreground">Created when the payment is confirmed.</p>
          ) : (
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
              <Row label="Amount">{formatNaira(payout.amount_kobo)}</Row>
              <Row label="Status">{PAYOUT_LABEL[payout.status]}</Row>
              {payout.released_kobo > 0 && <Row label="Paid so far">{formatNaira(payout.released_kobo)}</Row>}
              {payout.held_kobo > 0 && <Row label="Held">{formatNaira(payout.held_kobo)} until the problem is closed</Row>}
              <Row label="Due from">{payout.eligible_at ? lagosDateTime(payout.eligible_at) : "24 hours after the last check-out"}</Row>
              {["eligible", "on_hold"].includes(payout.status) && (
                <dd className="sm:col-span-2">
                  <Link href="/admin/payouts" className="inline-flex min-h-11 items-center underline underline-offset-4">
                    Release it from the payout queue
                  </Link>
                </dd>
              )}
              {split && (
                <dd className="text-base text-muted-foreground sm:col-span-2">
                  Payment mode is split at payment: Paystack settles the caregiver&apos;s share to their subaccount itself. This record tracks what they
                  are owed; a hold here does not stop Paystack&apos;s settlement.
                </dd>
              )}
            </dl>
          )}
        </Panel>

        <Panel title="Visits and issues">
          {!visits?.length ? (
            <p className="text-muted-foreground">No check-ins yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {visits.map((v) => (
                <li key={v.id}>
                  {v.check_in_at ? lagosDateTime(v.check_in_at) : "Not checked in"} to {v.check_out_at ? lagosDateTime(v.check_out_at) : "not checked out"}
                  <span className="block text-base text-muted-foreground">
                    {distanceText("In", v.check_in_distance_m, farM)}
                    {v.check_out_at ? `; ${distanceText("out", v.check_out_distance_m, farM)}` : ""}
                    {v.caregiver_note && !visitLogs?.some((l) => l.visit_id === v.id) ? `. Note: ${v.caregiver_note}` : ""}
                  </span>
                  {(() => {
                    const log = visitLogs?.find((l) => l.visit_id === v.id)
                    return log ? <VisitLogView log={log} recipientFirstName={(b.care_recipients?.name ?? "").split(" ")[0] || "They"} showFlags /> : null
                  })()}
                </li>
              ))}
            </ul>
          )}
          {!!issues?.length && (
            <ul className="mt-4 flex flex-col gap-2">
              {issues.map((i) => {
                const alerts = (Array.isArray(i.alerts) ? i.alerts : []) as { who: string; channel: string; to: string; ok: boolean }[]
                const missed = alerts.filter((a) => !a.ok)
                return (
                  <li key={i.id} className={i.type === "emergency" && i.status === "open" ? "rounded-lg p-3 ring-2 ring-destructive" : undefined}>
                    <Link href={`/admin/issues/${i.id}`} className="font-bold underline underline-offset-4">
                      {i.type === "emergency" ? "Emergency" : i.type === "incident" ? "Incident" : i.type}, {i.status}, {lagosDateTime(i.created_at)}
                    </Link>
                    {i.disputed_kobo > 0 ? `, ${formatNaira(i.disputed_kobo)} disputed` : ""}
                    {(() => {
                      const report = incidentReports?.find((r) => r.issue_id === i.id)
                      return report ? (
                        <div className="mt-2 rounded-lg bg-mist p-4">
                          <IncidentReportView report={report} />
                        </div>
                      ) : (
                        `: ${i.description}`
                      )
                    })()}
                    {i.lat !== null && i.lng !== null && (
                      <a href={`https://maps.google.com/?q=${i.lat},${i.lng}`} target="_blank" rel="noreferrer" className="block min-h-11 underline underline-offset-4">
                        Where it was raised
                      </a>
                    )}
                    {alerts.length > 0 && (
                      <span className="block text-base text-muted-foreground">
                        {alerts.length - missed.length} of {alerts.length} alerts delivered.
                        {missed.length > 0 && ` Not reached: ${missed.map((a) => `${a.who} by ${a.channel} (${a.to})`).join("; ")}. Phone them.`}
                      </span>
                    )}
                    {i.status === "open" || i.status === "investigating" ? (
                      <div className="mt-3 rounded-lg bg-mist p-4">
                        <ResolveIssueForm bookingId={b.id} issueId={i.id} disputedKobo={i.disputed_kobo} />
                      </div>
                    ) : (
                      i.outcome && <span className="mt-1 block">Decision: {i.outcome}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        {canReplace && (
          <Panel title="Replace the caregiver">
            <p className="mb-4 text-muted-foreground">
              If the caregiver cancels or cannot come, offer the family a replacement here, or cancel and refund below.
            </p>
            <ReplaceCaregiverForm bookingId={b.id} candidates={candidates} paidSplit={split && b.status === "confirmed"} />
          </Panel>
        )}

        {b.status !== "cancelled" && (
          <Panel title="Log an issue">
            <LogIssueForm bookingId={b.id} serviceKobo={b.service_kobo} />
          </Panel>
        )}

        {review && (
          <Panel title="Family's rating">
            <p>
              {review.rating} out of 5{review.comment ? `: ${review.comment}` : ""}
              {review.visible ? "" : " (hidden from the caregiver and their rating)"}
            </p>
            <div className="mt-4">
              <ReviewVisibility bookingId={b.id} reviewId={review.id} visible={review.visible} />
            </div>
          </Panel>
        )}

        {refundable && (
          <Panel title="Cancel and refund">
            <RefundForm bookingId={b.id} />
          </Panel>
        )}
      </div>
    </>
  )
}
