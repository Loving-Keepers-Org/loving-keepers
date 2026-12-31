import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { PlacementPayButton } from "@/components/site/placement-pay"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { PLACEMENT_FEE_KIND_LABEL, isPlacementFeeKind, placementTerms } from "@/lib/placement-fee"
import { createAdminClient } from "@/lib/supabase/admin"

// Reached from the emailed link only: never indexed, always fresh.
export const metadata: Metadata = { title: "Pay your placement fee | Loving Keepers", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

const day = (d: string) => lagosDate(`${d}T12:00:00+01:00`)

export default async function PlacementPayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paying?: string }> }) {
  const { token } = await params
  const { paying } = await searchParams
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const { data: v } = await createAdminClient().rpc("placement_payment_view", { p_token: token }).maybeSingle()
  if (!v) notFound()
  const first = v.full_name.trim().split(" ")[0]

  return (
    <div className="mx-auto max-w-2xl px-5 py-12 sm:px-8">
      <h1 className="text-3xl sm:text-4xl">Your caregiver placement</h1>

      {v.paid_at ? (
        <div className="mt-6 rounded-2xl bg-surface p-6 ring-1 ring-line" role="status">
          <p className="text-xl font-bold">Thank you, {first}. Your placement fee is paid.</p>
          <p className="mt-2">
            Paid {lagosDateTime(v.paid_at)}. {v.start_on ? `Your caregiver starts on ${day(v.start_on)}. ` : ""}
            {v.guarantee_until ? `If they leave or are not suitable before ${day(v.guarantee_until)}, tell us and we will find a replacement at no extra charge.` : ""}
          </p>
          <p className="mt-2 text-muted-foreground">A receipt is on its way to {v.email}. Your coordinator will follow up after the start.</p>
        </div>
      ) : paying ? (
        <div className="mt-6 rounded-2xl bg-surface p-6 ring-1 ring-line" role="status">
          <p className="text-xl font-bold">We are confirming your payment.</p>
          <p className="mt-2">This usually takes less than a minute. Refresh this page, or wait for the receipt by email. If money left your account and nothing changes within an hour, contact us.</p>
          <Link href={`/placement/pay/${token}`} className="mt-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            Refresh
          </Link>
        </div>
      ) : !v.payable ? (
        <p className="mt-6 rounded-2xl bg-surface p-6 ring-1 ring-line">
          This payment link is no longer open. Please{" "}
          <Link href="/contact" className="underline underline-offset-4">
            contact us
          </Link>{" "}
          and your coordinator will help.
        </p>
      ) : (
        <>
          <p className="mt-3 text-lg text-muted-foreground">
            Hello {first}. Thank you for choosing your caregiver. Pay the placement fee to confirm the placement.
          </p>
          <dl className="mt-6 grid gap-x-6 gap-y-3 rounded-2xl bg-surface p-6 ring-1 ring-line sm:grid-cols-[12rem_1fr]">
            <dt className="font-bold">Placement</dt>
            <dd>
              {isPlacementFeeKind(v.fee_kind) ? PLACEMENT_FEE_KIND_LABEL[v.fee_kind] : "Custom placement"}
              {v.fee_caregivers > 1 ? `, ${v.fee_caregivers} caregivers` : ""}
              {v.fee_urgent ? ", urgent start" : ""}
            </dd>
            {v.assignment_location && (
              <>
                <dt className="font-bold">Where</dt>
                <dd>{v.assignment_location}</dd>
              </>
            )}
            {v.start_on && (
              <>
                <dt className="font-bold">Caregiver starts</dt>
                <dd>{day(v.start_on)}</dd>
              </>
            )}
            <dt className="font-bold">Placement fee</dt>
            <dd className="text-2xl font-bold">{formatNaira(v.fee_kobo)}</dd>
          </dl>

          <h2 className="mt-8 text-xl">The terms</h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-6">
            {placementTerms(v.guarantee_days).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-base text-muted-foreground">
            Full terms of use:{" "}
            <Link href="/terms" className="underline underline-offset-4">
              lovingkeepers.com/terms
            </Link>
          </p>

          <div className="mt-8">
            <PlacementPayButton token={token} />
          </div>
        </>
      )}
    </div>
  )
}
