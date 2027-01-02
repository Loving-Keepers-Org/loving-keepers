// Pure helpers for the admin overview: periods, comparisons and short labels. The numbers come
// from public.admin_overview (one database call, in Lagos time).

export const PERIODS = [
  { key: "today", label: "Today", prev: "yesterday", unit: "hour" },
  { key: "7d", label: "7 days", prev: "the 7 days before", unit: "day" },
  { key: "30d", label: "30 days", prev: "the 30 days before", unit: "day" },
  { key: "12m", label: "12 months", prev: "the 12 months before", unit: "month" },
] as const
export type Period = (typeof PERIODS)[number]["key"]
export type Point = { at: string; paid_in: number | null; ours: number | null; visits: number }
export type Overview = {
  period: Period
  money: boolean
  kpi: { paid_in: number | null; paid_in_prev: number | null; ours: number | null; ours_prev: number | null; visits: number; visits_prev: number; caregivers: number; approved: number; approved_prev: number }
  series: Point[]
  funnel: { requests: number; matched: number; paid: number; completed: number }
}

export const parsePeriod = (v: unknown): Period => (PERIODS.some((p) => p.key === v) ? (v as Period) : "7d")
export const periodInfo = (p: Period) => PERIODS.find((x) => x.key === p)!

/** "+18%", "−4%", "+6", "New" or "No change", and which way it went. */
export function change(cur: number, prev: number, asPercent: boolean): { text: string; dir: "up" | "down" | "flat" } {
  if (cur === prev) return { text: "No change", dir: "flat" }
  const dir = cur > prev ? "up" : "down"
  if (!asPercent) return { text: `${cur > prev ? "+" : "−"}${Math.abs(cur - prev)}`, dir }
  if (prev === 0) return { text: "New", dir: "up" }
  const pct = Math.round((Math.abs(cur - prev) / prev) * 100)
  return { text: `${dir === "up" ? "+" : "−"}${pct}%`, dir }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

/** The bucket's label under the bar ("9am", "Tue", "14", "Mar") and its full name for the tooltip. */
export function bucketLabel(at: string, period: Period): { short: string; long: string } {
  const [date, time] = at.split("T")
  const [y, m, d] = date.split("-").map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  if (period === "today") {
    const h = Number(time.slice(0, 2))
    const hr = `${h % 12 || 12}${h < 12 ? "am" : "pm"}`
    return { short: hr, long: `${hr} to ${(h + 1) % 12 || 12}${h + 1 < 12 || h + 1 === 24 ? "am" : "pm"}` }
  }
  if (period === "12m") return { short: MONTHS[m - 1], long: `${MONTHS[m - 1]} ${y}` }
  return { short: period === "7d" ? DAYS[day] : String(d), long: `${DAYS[day]} ${d} ${MONTHS[m - 1]}` }
}

/** How long something has waited: "12 min", "3 h", "2 d". */
export function waited(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000))
  if (min < 60) return `${min} min`
  if (min < 48 * 60) return `${Math.round(min / 60)} h`
  return `${Math.round(min / 1440)} d`
}

/** Naira in short form for headline numbers: ₦850, ₦12.5k, ₦2.03m. */
export function shortNaira(kobo: number): string {
  const n = kobo / 100
  const trim = (x: number, dp: number) => x.toFixed(dp).replace(/\.?0+$/, "")
  if (Math.abs(n) >= 1_000_000) return `₦${trim(n / 1_000_000, 2)}m`
  if (Math.abs(n) >= 10_000) return `₦${trim(n / 1000, 1)}k`
  return `₦${Math.round(n).toLocaleString("en-NG")}`
}
