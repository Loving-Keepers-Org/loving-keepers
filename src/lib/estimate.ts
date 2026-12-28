import { applyBps } from "./money"

// The price shown before booking: the same sums as the database's quote_request. It is an estimate;
// the database works the amount out again when the request is sent and at payment.

export type DatedRates = {
  /** Extra for each care day on a Saturday or Sunday, in basis points. */
  weekendBps: number
  /** Extra for each care day on a public holiday, instead of the weekend rate. */
  holidayBps: number
  /** Public holidays as YYYY-MM-DD. */
  holidays: string[]
}

export function estimate(input: {
  hourlyKobo: number
  hours: number
  packagePriceKobo?: number
  /** Monthly packages for special-needs care cost more (settings.special_needs_package_uplift_bps). */
  upliftBps?: number
  feeBps: number
  /** Weekend and holiday rates, once the plan and start date are known. */
  dated?: { kind: "shift" | "weekly" | "monthly"; startDate: string; weekdays: number[]; rates: DatedRates }
}) {
  const base = input.packagePriceKobo ?? input.hourlyKobo * input.hours
  const uplift = input.packagePriceKobo !== undefined && input.upliftBps ? applyBps(base, input.upliftBps) : 0
  const dated =
    input.packagePriceKobo !== undefined && input.dated
      ? datedUplift(base + uplift, input.dated.kind, input.dated.startDate, input.dated.weekdays, input.dated.rates)
      : 0
  const fee = applyBps(base + uplift + dated, input.feeBps)
  return { base, uplift, dated, fee, total: base + uplift + dated + fee }
}

const DAY_MS = 86_400_000
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** The care days of a plan starting on `start`: as private.care_days in the database. */
export function careDays(kind: "shift" | "weekly" | "monthly", start: string, weekdays: number[]): string[] {
  const first = toDate(start)
  if (Number.isNaN(first.getTime())) return []
  if (kind === "shift") return [start]
  let last: Date
  if (kind === "weekly") last = new Date(first.getTime() + 6 * DAY_MS)
  else {
    // A month later (the last day of the month when it has no such day), less one day.
    const y = first.getUTCFullYear()
    const m = first.getUTCMonth() + 1
    const lastOfMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    last = new Date(Date.UTC(y, m, Math.min(first.getUTCDate(), lastOfMonth)) - DAY_MS)
  }
  const days: string[] = []
  for (let t = first.getTime(); t <= last.getTime(); t += DAY_MS) {
    const d = new Date(t)
    if (weekdays.includes(d.getUTCDay())) days.push(iso(d))
  }
  return days
}

/** What weekends and public holidays add to a plan's price: as private.dated_uplift in the database. */
export function datedUplift(amountKobo: number, kind: "shift" | "weekly" | "monthly", start: string, weekdays: number[], rates: DatedRates): number {
  if (!start) return 0
  const days = careDays(kind, start, weekdays)
  if (!days.length) return 0
  const holidays = new Set(rates.holidays)
  let bps = 0
  for (const d of days) {
    if (holidays.has(d)) bps += rates.holidayBps
    else if ([0, 6].includes(toDate(d).getUTCDay())) bps += rates.weekendBps
  }
  return Math.round((amountKobo * bps) / days.length / 10000)
}
