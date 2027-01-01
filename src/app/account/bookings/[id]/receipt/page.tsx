import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Wordmark } from "@/components/brand/wordmark"
import { PrintButton } from "@/components/family/booking-actions"
import { getBookingView } from "@/lib/family/booking"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Receipt | Loving Keepers" }

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const view = await getBookingView(id)
  if (!view) notFound()
  const { booking: b, payments, caregiver } = view
  const pay = payments.find((p) => p.confirms_booking) ?? payments.find((p) => p.status !== "failed")
  if (!pay || !pay.paid_at) notFound()
  const refunded = pay.refunds.filter((r) => r.status === "processed").reduce((s, r) => s + r.amount_kobo, 0)

  const rows: [string, number][] = [
    ["Care", b.service_kobo],
    ["Transport", b.transport_kobo],
    ["Care assessment", b.assessment_fee_kobo],
    ["Care assessment credit", -b.assessment_credit_kobo],
    ["Payment and protection fee", pay.fee_kobo],
  ]

  return (
    <article className="flex flex-col gap-6 rounded-xl bg-surface p-6 ring-1 ring-line print:ring-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Wordmark />
        <PrintButton />
      </div>
      <h1 className="text-3xl">Receipt</h1>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
        <dt className="font-bold">Reference</dt>
        <dd className="break-all">{pay.paystack_reference}</dd>
        <dt className="font-bold">Paid on</dt>
        <dd>{lagosDateTime(pay.paid_at)}</dd>
        <dt className="font-bold">For</dt>
        <dd>
          {view.serviceName} for {view.recipientName}
          {caregiver ? `, with ${caregiver.fullName ?? caregiver.firstName}` : ""}
        </dd>
        <dt className="font-bold">Dates</dt>
        <dd>
          {lagosDateTime(b.start_at)} to {lagosDateTime(b.end_at)}
        </dd>
      </dl>
      <table className="w-full text-left">
        <caption className="sr-only">Amounts</caption>
        <tbody>
          {rows
            .filter(([, k]) => k !== 0)
            .map(([label, k]) => (
              <tr key={label} className="border-b border-line">
                <th scope="row" className="py-2 font-normal">
                  {label}
                </th>
                <td className="py-2 text-right tabular-nums">{k < 0 ? `−${formatNaira(-k)}` : formatNaira(k)}</td>
              </tr>
            ))}
          <tr>
            <th scope="row" className="py-2">
              Total paid
            </th>
            <td className="py-2 text-right font-bold tabular-nums">{formatNaira(pay.amount_kobo)}</td>
          </tr>
          {refunded > 0 && (
            <tr>
              <th scope="row" className="py-2 font-normal">
                Refunded
              </th>
              <td className="py-2 text-right tabular-nums">−{formatNaira(refunded)}</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="text-base text-muted-foreground">Paid through Paystack. Amounts in Nigerian naira.</p>
      <Link href={`/account/bookings/${b.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4 print:hidden">
        Back to the booking
      </Link>
    </article>
  )
}
