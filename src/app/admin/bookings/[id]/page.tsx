import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { RefundForm } from "@/components/admin/money-controls"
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

  const [{ data: payments }, { data: payout }, { data: visits }, { data: issues }, { data: mode }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, paystack_reference, amount_kobo, fee_kobo, international_fee, card_country, channel, status, paid_at, confirms_booking, refunds(id, amount_kobo, status, reason, kind, created_at)")
      .eq("booking_id", id)
      .order("created_at"),
    supabase.from("payouts").select("*").eq("booking_id", id).maybeSingle(),
    supabase.from("visits").select("id, check_in_at, check_out_at").eq("booking_id", id).order("check_in_at"),
    supabase.from("issues").select("id, type, status, disputed_kobo, description").eq("booking_id", id).order("created_at"),
    supabase.from("settings").select("value").eq("key", "payment_mode").maybeSingle(),
  ])
  const paid = (payments ?? []).filter((p) => p.status === "paid" || p.status === "partially_refunded" || p.status === "refunded")
  const refundable = paid.some((p) => p.status !== "refunded")
  const split = mode?.value === "split_at_payment"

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
              {payout.held_kobo > 0 && <Row label="Held">{formatNaira(payout.held_kobo)} until the problem is closed</Row>}
              <Row label="Due from">{payout.eligible_at ? lagosDateTime(payout.eligible_at) : "24 hours after the last check-out"}</Row>
              {split && (
                <dd className="text-base text-muted-foreground sm:col-span-2">
                  Payment mode is split at payment: Paystack settles the caregiver&apos;s share to their subaccount itself. This record tracks what they
                  are owed; a hold here does not stop Paystack&apos;s settlement.
                </dd>
              )}
            </dl>
          )}
        </Panel>

        <Panel title="Visits">
          {!visits?.length ? (
            <p className="text-muted-foreground">No check-ins yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {visits.map((v) => (
                <li key={v.id}>
                  {v.check_in_at ? lagosDateTime(v.check_in_at) : "Not checked in"} to {v.check_out_at ? lagosDateTime(v.check_out_at) : "not checked out"}
                </li>
              ))}
            </ul>
          )}
          {!!issues?.length && (
            <ul className="mt-4 flex flex-col gap-2">
              {issues.map((i) => (
                <li key={i.id}>
                  {i.type}, {i.status}
                  {i.disputed_kobo > 0 ? `, ${formatNaira(i.disputed_kobo)} disputed` : ""}: {i.description}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {refundable && (
          <Panel title="Cancel and refund">
            <RefundForm bookingId={b.id} />
          </Panel>
        )}
      </div>
    </>
  )
}
