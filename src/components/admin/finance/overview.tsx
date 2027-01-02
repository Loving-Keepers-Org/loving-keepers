import Link from "next/link"
import { cn } from "cn"
import { BarChart } from "@/components/admin/overview/charts"
import { MonthClose } from "@/components/admin/finance/month-close"
import { PeriodBar, rangeQuery } from "@/components/admin/finance/period"
import { monthLabel, type Line, type Range, type Statement, type Summary } from "@/lib/finance/books"
import { formatNaira } from "@/lib/money"

export type MonthRow = { month: string; money_in: number; money_out: number; closed: boolean }

const signed = (kobo: number) => (kobo < 0 ? `−${formatNaira(-kobo)}` : formatNaira(kobo))

function Lines({ lines, minus = false }: { lines: Line[]; minus?: boolean }) {
  return (
    <>
      {lines.map((l) => (
        <div key={l.key} className="flex justify-between gap-4 py-1.5 pl-3">
          <dt>{l.label}{l.n ? <span className="text-muted-foreground"> · {l.n}</span> : null}</dt>
          <dd className="tabular-nums">{minus && l.kobo ? `(${formatNaira(l.kobo)})` : formatNaira(l.kobo)}</dd>
        </div>
      ))}
    </>
  )
}

function Total({ label, kobo, strong = false }: { label: string; kobo: number; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4 border-t border-line py-2", strong && "border-t-2 border-foreground text-lg")}>
      <dt className="font-bold">{label}</dt>
      <dd className={cn("font-bold tabular-nums", kobo < 0 && "text-destructive")}>{signed(kobo)}</dd>
    </div>
  )
}

export function FinanceOverview({ range, st, summary, months, closed, today }: { range: Range; st: Statement; summary: Summary; months: MonthRow[]; closed: { at: string; note: string } | null; today: string }) {
  const q = rangeQuery(range)
  const cards = [
    { label: "Money in", value: formatNaira(st.cashIn), hint: "Everything received, capital included" },
    { label: "Money out", value: formatNaira(st.cashOut), hint: "Everything paid out, capital included" },
    { label: "Net result", value: signed(st.net), hint: "Revenue less costs, fees and expenses", tone: st.net < 0 ? "bad" : "good" },
    { label: "Our share of bookings paid", value: formatNaira(summary.our_share), hint: "What we keep once caregivers are paid" },
  ]
  const bars = months.map((m) => ({ key: m.month, short: monthLabel(m.month.slice(0, 7)).slice(0, 3), long: monthLabel(m.month.slice(0, 7)), value: m.money_in, shown: formatNaira(m.money_in) }))
  return (
    <div className="flex min-w-0 flex-col gap-6 [&>*]:min-w-0">
      <PeriodBar path="/admin/finance" range={range} exportHref={`/admin/finance/export?kind=statement&${q}`} />
      <p className="text-lg font-bold">{range.label}</p>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <li key={c.label} className="rounded-2xl bg-card p-5 ring-1 ring-line">
            <p className="text-muted-foreground">{c.label}</p>
            <p className={cn("mt-2 text-2xl font-bold tabular-nums", c.tone === "bad" && "text-destructive")}>{c.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.hint}</p>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <section aria-labelledby="pl-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="pl-h" className="text-xl">Income statement</h2>
            <Link href={`/admin/finance/ledger?${q}`} className="font-bold text-accent underline-offset-4 hover:underline">See every entry</Link>
          </div>
          <dl className="mt-4">
            <p className="pb-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">Revenue</p>
            <Lines lines={st.revenue} />
            <Total label="Total revenue" kobo={st.revenueTotal} />
            <p className="pt-3 pb-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">Cost of care</p>
            <Lines lines={st.costOfCare} minus />
            <Total label="Gross margin" kobo={st.grossMargin} />
            <p className="pt-3 pb-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">Fees and expenses</p>
            <Lines lines={st.fees} minus />
            {st.expenses.length ? <Lines lines={st.expenses} minus /> : <p className="py-1.5 pl-3 text-muted-foreground">No expenses recorded. <Link href="/admin/finance/entries" className="underline underline-offset-4">Add one</Link></p>}
            <Total label="Net result" kobo={st.net} strong />
          </dl>
          {st.capital.length > 0 && (
            <dl className="mt-5 rounded-xl bg-mist/60 p-3">
              <p className="pb-1 text-sm font-bold text-muted-foreground">Capital (moves cash, not part of the result)</p>
              {st.capital.map((l) => (
                <div key={l.key} className="flex justify-between gap-4 py-1"><dt>{l.label}</dt><dd className="tabular-nums">{signed(l.kobo)}</dd></div>
              ))}
            </dl>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="now-h" className="rounded-2xl bg-sidebar p-5 text-white">
            <h2 id="now-h" className="text-xl text-white">Not ours yet</h2>
            <p className="mt-1 text-white/70">Right now, whatever the period</p>
            <dl className="mt-4 grid gap-4">
              <div><dt className="text-white/70">Owed to caregivers</dt><dd className="text-2xl font-bold tabular-nums">{formatNaira(summary.owed_to_caregivers)}</dd></div>
              <div><dt className="text-white/70">Family money for care not yet finished</dt><dd className="text-2xl font-bold tabular-nums">{formatNaira(summary.held_for_care)}</dd></div>
            </dl>
            <Link href="/admin/payouts" className="mt-4 inline-flex min-h-11 items-center font-bold text-white underline underline-offset-4">Open payouts</Link>
          </section>
          {range.month && <MonthClose month={range.month} label={monthLabel(range.month)} closed={closed} finished={range.to < today} />}
        </div>
      </div>

      <section aria-labelledby="months-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="months-h" className="text-xl">Money in per month</h2>
          <span className="text-muted-foreground">Last 12 months, capital left out</span>
        </div>
        <div className="mt-10"><BarChart bars={bars} caption="Money in per month, last 12 months" empty="No money has moved yet" /></div>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead className="text-sm text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-2 font-bold">Month</th><th scope="col" className="py-2 text-right font-bold">In</th><th scope="col" className="py-2 text-right font-bold">Out</th><th scope="col" className="py-2 text-right font-bold">Net</th><th scope="col" className="py-2 pl-4 font-bold">Books</th></tr></thead>
            <tbody className="divide-y divide-line">
              {[...months].reverse().map((m) => (
                <tr key={m.month}>
                  <th scope="row" className="py-2 font-normal"><Link href={`/admin/finance?period=${m.month.slice(0, 7)}`} className="underline-offset-4 hover:underline">{monthLabel(m.month.slice(0, 7))}</Link></th>
                  <td className="py-2 text-right tabular-nums">{formatNaira(m.money_in)}</td>
                  <td className="py-2 text-right tabular-nums">{formatNaira(m.money_out)}</td>
                  <td className={cn("py-2 text-right font-bold tabular-nums", m.money_in - m.money_out < 0 && "text-destructive")}>{signed(m.money_in - m.money_out)}</td>
                  <td className="py-2 pl-4 text-muted-foreground">{m.closed ? "Closed" : "Open"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        {(["by_service", "by_city"] as const).map((k) => (
          <section key={k} aria-label={k === "by_service" ? "By service" : "By city"} className="rounded-2xl bg-card p-5 ring-1 ring-line">
            <h2 className="text-xl">Booking payments by {k === "by_service" ? "service" : "city"}</h2>
            {summary[k].length ? (
              <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead className="text-sm text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-2 font-bold">{k === "by_service" ? "Service" : "City"}</th><th scope="col" className="py-2 text-right font-bold">Payments</th><th scope="col" className="py-2 text-right font-bold">Paid</th><th scope="col" className="py-2 text-right font-bold">Our share</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {summary[k].map((r) => (
                    <tr key={r.name}><th scope="row" className="py-2 font-normal">{r.name}</th><td className="py-2 text-right tabular-nums">{r.n}</td><td className="py-2 text-right tabular-nums">{formatNaira(r.paid)}</td><td className="py-2 text-right font-bold tabular-nums">{formatNaira(r.ours)}</td></tr>
                  ))}
                </tbody>
              </table>
              </div>
            ) : (
              <p className="mt-3 text-muted-foreground">No booking payments in this period.</p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
