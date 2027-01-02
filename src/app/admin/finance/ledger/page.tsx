import type { Metadata } from "next"
import Link from "next/link"
import { PeriodBar, rangeParams, rangeQuery } from "@/components/admin/finance/period"
import { Pager } from "@/components/admin/pager"
import { paging } from "@/lib/admin/paging"
import { ENTRY_CATEGORIES, SYSTEM_CATEGORIES, categoryLabel, parseRange, type Summary } from "@/lib/finance/books"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Ledger | Loving Keepers admin" }
export const dynamic = "force-dynamic"

const ALL_CATEGORIES = { ...SYSTEM_CATEGORIES, ...Object.assign({}, ...Object.values(ENTRY_CATEGORIES)) } as Record<string, string>

export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; category?: string; page?: string }> }) {
  const sp = await searchParams
  const range = parseRange(sp)
  const category = sp.category && sp.category in ALL_CATEGORIES ? sp.category : null
  const pg = paging(sp.page, 50)
  const db = await createClient()
  let query = db.rpc("finance_ledger", { p_from: range.from, p_to: range.to }, { count: "exact" })
  if (category) query = query.eq("category", category)
  const [{ data: rows, error, count }, summary] = await Promise.all([query.range(pg.from, pg.to), db.rpc("finance_summary", { p_from: range.from, p_to: range.to })])
  const cats = (summary.data as unknown as Summary | null)?.categories ?? {}
  const totIn = category ? (cats[category]?.in ?? 0) : Object.values(cats).reduce((t, c) => t + c.in, 0)
  const totOut = category ? (cats[category]?.out ?? 0) : Object.values(cats).reduce((t, c) => t + c.out, 0)
  const params = { ...rangeParams(range), category }

  return (
    <div className="flex min-w-0 flex-col gap-5 [&>*]:min-w-0">
      <PeriodBar path="/admin/finance/ledger" range={range} extra={{ category }} exportHref={`/admin/finance/export?kind=ledger&${rangeQuery(range, { category })}`} />
      <form method="get" className="flex flex-wrap items-end gap-2">
        {Object.entries(rangeParams(range)).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-muted-foreground">Category</span>
          <select name="category" defaultValue={category ?? ""} className="min-h-11 rounded-lg border border-line bg-card px-3">
            <option value="">Everything</option>
            {Object.entries(ALL_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center rounded-lg border border-line bg-card px-4 font-bold hover:bg-mist">Filter</button>
      </form>

      <div className="flex flex-wrap gap-x-8 gap-y-2 rounded-2xl bg-card p-5 ring-1 ring-line">
        <p><span className="text-muted-foreground">{range.label}{category ? `, ${categoryLabel(category)}` : ""}: </span></p>
        <p>In <b className="tabular-nums">{formatNaira(totIn)}</b></p>
        <p>Out <b className="tabular-nums">{formatNaira(totOut)}</b></p>
        <p>Net <b className="tabular-nums">{totIn - totOut < 0 ? `−${formatNaira(totOut - totIn)}` : formatNaira(totIn - totOut)}</b></p>
      </div>

      {error ? (
        <p role="alert" className="font-bold text-destructive">The ledger could not be loaded. Refresh the page.</p>
      ) : !rows?.length ? (
        <p className="rounded-xl bg-card p-6 text-muted-foreground">No money moved in this period{category ? " in this category" : ""}.</p>
      ) : (
        <div>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[760px] text-left">
              <thead className="bg-mist/70 text-sm text-muted-foreground">
                <tr><th scope="col" className="px-4 py-2.5 font-bold">When</th><th scope="col" className="py-2.5 font-bold">Description</th><th scope="col" className="py-2.5 font-bold">Category</th><th scope="col" className="py-2.5 font-bold">Reference</th><th scope="col" className="py-2.5 text-right font-bold">In</th><th scope="col" className="px-4 py-2.5 text-right font-bold">Out</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={`${r.source}-${r.source_id}-${r.category}`} className="hover:bg-mist/40">
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums">{lagosDateTime(r.occurred_at)}</td>
                    <td className="py-2.5">
                      {r.booking_id ? <Link href={`/admin/bookings/${r.booking_id}`} className="underline-offset-4 hover:underline">{r.description}</Link> : r.source === "entry" ? <Link href={`/admin/finance/entries?edit=${r.source_id}`} className="underline-offset-4 hover:underline">{r.description}</Link> : r.description}
                    </td>
                    <td className="py-2.5 text-muted-foreground">{categoryLabel(r.category)}</td>
                    <td className="max-w-40 truncate py-2.5 font-mono text-sm text-muted-foreground">{r.reference}</td>
                    <td className="py-2.5 text-right tabular-nums">{r.money_in ? formatNaira(r.money_in) : ""}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.money_out ? formatNaira(r.money_out) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager path="/admin/finance/ledger" params={params} page={pg.page} size={pg.size} total={count ?? 0} noun="entries" />
        </div>
      )}
    </div>
  )
}
