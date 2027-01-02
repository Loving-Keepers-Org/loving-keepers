import { formatNaira } from "@/lib/money"
import type { PublicRates } from "@/lib/public/rates"

/** The lowest plan for a service, daily plans first: the "From ₦18,000 a day" line. */
export function lowestPlan(rates: PublicRates | null, code: string) {
  if (!rates) return null
  const plans = rates.packages.filter((p) => p.serviceCode === code || p.serviceCode === null)
  const daily = plans.filter((p) => p.kind === "shift")
  const pool = daily.length ? daily : plans
  if (!pool.length) return null
  return pool.reduce((a, b) => (b.priceKobo < a.priceKobo ? b : a))
}

export function fromLine(rates: PublicRates | null, code: string): string | null {
  const low = lowestPlan(rates, code)
  if (!low) return null
  return `From ${formatNaira(low.priceKobo)} ${low.kind === "monthly" ? "a month" : low.kind === "weekly" ? "a week" : "a day"}`
}
