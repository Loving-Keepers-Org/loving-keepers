import type { Metadata } from "next"
import Link from "next/link"
import { Receipt } from "lucide-react"
import { Pill } from "@/components/family/page-ui"
import { Empty } from "@/components/family/care-list"
import { Band, FloatCard, Lift } from "@/components/portal/band"
import { getFamily } from "@/lib/family/data"
import { lagosDate } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Payments | Loving Keepers" }

const STATUS = {
  paid: { label: "Paid", tone: "ok" },
  refunded: { label: "Refunded", tone: "quiet" },
  partially_refunded: { label: "Part refunded", tone: "quiet" },
} as const

export default async function PaymentsPage() {
  const { supabase, profile } = await getFamily()
  // Only payments that went through: abandoned and failed checkouts charged nothing.
  const { data, error } = await supabase
    .from("payments")
    .select("id, booking_id, paystack_reference, amount_kobo, status, paid_at, created_at, refunds(amount_kobo, status), bookings(start_at, booking_requests(services(name), care_recipients(name)))")
    .eq("payer_profile_id", profile.id)
    .in("status", ["paid", "refunded", "partially_refunded"])
    .order("created_at", { ascending: false })
    .limit(200)
  const list = (data ?? []).map((p) => ({
    ...p,
    refunded: p.refunds.filter((r) => r.status === "processed").reduce((t, r) => t + r.amount_kobo, 0),
    pendingRefund: p.refunds.some((r) => r.status === "pending"),
  }))
  const paid = list.reduce((t, p) => t + p.amount_kobo, 0)
  const refunded = list.reduce((t, p) => t + p.refunded, 0)

  return (
    <>
      <Band title="Payments">
        <p className="mt-1 max-w-xl text-white/75">You pay when you book. We pay the caregiver after the care is done.</p>
        <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
          <div>
            <dt className="text-base text-white/70">Total paid</dt>
            <dd className="text-3xl font-bold tabular-nums">{formatNaira(paid)}</dd>
          </div>
          <div>
            <dt className="text-base text-white/70">Refunded to you</dt>
            <dd className="text-3xl font-bold tabular-nums">{formatNaira(refunded)}</dd>
          </div>
        </dl>
      </Band>
      <Lift>
        {error ? (
          <FloatCard>
            <p role="alert" className="font-bold text-destructive">
              Your payments could not be loaded. Refresh the page.
            </p>
          </FloatCard>
        ) : list.length === 0 ? (
          <Empty icon={Receipt} title="No payments yet">
            When you pay for a booking, the payment and its receipt appear here.
          </Empty>
        ) : (
          <FloatCard>
            <h2 className="mb-2 text-xl">{list.length === 1 ? "1 payment" : `${list.length} payments`}</h2>
            <ul className="flex flex-col divide-y divide-line">
              {list.map((p) => {
                const req = p.bookings?.booking_requests
                const s = STATUS[p.status as keyof typeof STATUS]
                return (
                  <li key={p.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        {req?.services?.name ?? "Care"}
                        {req?.care_recipients?.name ? ` for ${req.care_recipients.name}` : ""}
                      </p>
                      <p className="text-base text-muted-foreground">
                        Paid {lagosDate(p.paid_at ?? p.created_at)}
                        {p.bookings?.start_at ? ` · care from ${lagosDate(p.bookings.start_at)}` : ""}
                      </p>
                      {(p.refunded > 0 || p.pendingRefund) && (
                        <p className="text-base">
                          {p.refunded > 0 && `${formatNaira(p.refunded)} refunded. `}
                          {p.pendingRefund && "A refund is on its way."}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <span className="flex items-center gap-2">
                        <span className="text-lg font-bold tabular-nums">{formatNaira(p.amount_kobo)}</span>
                        {s && <Pill tone={s.tone}>{s.label}</Pill>}
                      </span>
                      <span className="flex gap-1">
                        <Link href={`/account/bookings/${p.booking_id}`} className="inline-flex min-h-11 items-center rounded-lg px-2 font-bold text-muted-foreground hover:text-foreground">
                          Booking
                        </Link>
                        <Link href={`/account/bookings/${p.booking_id}/receipt`} className="inline-flex min-h-11 items-center rounded-lg px-2 font-bold text-accent hover:underline">
                          Receipt
                        </Link>
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </FloatCard>
        )}
      </Lift>
    </>
  )
}
