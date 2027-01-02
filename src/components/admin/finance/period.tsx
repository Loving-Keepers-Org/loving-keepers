import { Download } from "lucide-react"
import { monthLabel, recentMonths, type Range } from "@/lib/finance/books"

// Picks the range every finance page shows: a month, the year so far, or two dates. A plain GET
// form, so the choice lives in the address.

export function PeriodBar({ path, range, extra = {}, exportHref }: { path: string; range: Range; extra?: Record<string, string | null>; exportHref?: string }) {
  const months = recentMonths(24).filter((m) => m >= "2026-01")
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <form method="get" action={path} className="flex flex-wrap items-end gap-2">
        {Object.entries(extra).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-muted-foreground">Period</span>
          <select name="period" defaultValue={range.key === "custom" ? "custom" : range.key} className="min-h-11 rounded-lg border border-line bg-card px-3">
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            <option value="ytd">This year so far</option>
            <option value="custom">Dates below</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-muted-foreground">From</span>
          <input type="date" name="from" defaultValue={range.key === "custom" ? range.from : ""} min="2026-01-01" className="min-h-11 rounded-lg border border-line bg-card px-3" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-muted-foreground">To</span>
          <input type="date" name="to" defaultValue={range.key === "custom" ? range.to : ""} min="2026-01-01" className="min-h-11 rounded-lg border border-line bg-card px-3" />
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center rounded-lg bg-foreground px-4 font-bold text-white">Show</button>
      </form>
      {exportHref && (
        <a href={exportHref} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-card px-4 font-bold hover:bg-mist">
          <Download aria-hidden className="size-4" /> Download CSV
        </a>
      )}
    </div>
  )
}

export const rangeParams = (r: Range) => (r.key === "custom" ? { period: "custom", from: r.from, to: r.to } : { period: r.key, from: null, to: null })
export const rangeQuery = (r: Range, more: Record<string, string | null> = {}) =>
  new URLSearchParams(Object.entries({ ...rangeParams(r), ...more }).filter((e): e is [string, string] => !!e[1])).toString()
