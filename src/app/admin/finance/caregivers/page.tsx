import type { Metadata } from "next"
import Link from "next/link"
import { PeriodBar, rangeQuery } from "@/components/admin/finance/period"
import { parseRange } from "@/lib/finance/books"
import { lagosDate } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Caregiver statements | Loving Keepers admin" }
export const dynamic = "force-dynamic"

// What each caregiver was paid in a period, from Paystack transfers that reached their bank.
export default async function CaregiverStatementsPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const range = parseRange(await searchParams)
  const db = await createClient()
  const { data: rows, error } = await db.rpc("finance_caregiver_totals", { p_from: range.from, p_to: range.to })
  const total = (rows ?? []).reduce((t, r) => t + Number(r.paid_kobo), 0)
  const q = rangeQuery(range)

  return (
    <div className="flex min-w-0 flex-col gap-6 [&>*]:min-w-0">
      <PeriodBar path="/admin/finance/caregivers" range={range} exportHref={`/admin/finance/export?kind=caregivers&${q}`} />
      {error ? (
        <p role="alert" className="font-bold text-destructive">The statements could not be loaded. Refresh the page.</p>
      ) : !rows?.length ? (
        <p className="rounded-xl bg-card p-6 text-muted-foreground">No caregiver was paid in {range.label}.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            <span className="font-bold text-foreground tabular-nums">{formatNaira(total)}</span> paid to {rows.length} {rows.length === 1 ? "caregiver" : "caregivers"} in {range.label}. Each statement lists every transfer, for their records or tax.
          </p>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[680px] text-left">
              <thead className="bg-mist/70 text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-bold">Caregiver</th>
                  <th scope="col" className="py-2.5 text-right font-bold">Bookings</th>
                  <th scope="col" className="py-2.5 text-right font-bold">Transfers</th>
                  <th scope="col" className="py-2.5 font-bold pl-6">Last paid</th>
                  <th scope="col" className="py-2.5 text-right font-bold">Paid</th>
                  <th scope="col" className="px-4 py-2.5"><span className="sr-only">Statement</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.caregiver_id} className="hover:bg-mist/40">
                    <td className="px-4 py-2.5 font-bold"><Link href={`/admin/caregivers/${r.caregiver_id}`} className="underline-offset-4 hover:underline">{r.full_name}</Link></td>
                    <td className="py-2.5 text-right tabular-nums">{r.bookings}</td>
                    <td className="py-2.5 text-right tabular-nums">{r.transfers}</td>
                    <td className="py-2.5 pl-6 whitespace-nowrap">{r.last_paid_at ? lagosDate(r.last_paid_at) : "—"}</td>
                    <td className="py-2.5 text-right font-bold whitespace-nowrap tabular-nums">{formatNaira(Number(r.paid_kobo))}</td>
                    <td className="px-4 py-2.5 text-right">
                      <a href={`/admin/finance/export?kind=caregiver&id=${r.caregiver_id}&${q}`} className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">Statement (CSV)</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
