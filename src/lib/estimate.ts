import { applyBps } from "./money"

// The price shown before booking: the same sums as the price estimator on /services. It is an
// estimate; the database works the amount out again when the request is sent and at payment.
export function estimate(input: {
  hourlyKobo: number
  hours: number
  packagePriceKobo?: number
  /** Monthly packages for special-needs care cost more (settings.special_needs_package_uplift_bps). */
  upliftBps?: number
  feeBps: number
}) {
  const base = input.packagePriceKobo ?? input.hourlyKobo * input.hours
  const uplift = input.packagePriceKobo !== undefined && input.upliftBps ? applyBps(base, input.upliftBps) : 0
  const fee = applyBps(base + uplift, input.feeBps)
  return { base, uplift, fee, total: base + uplift + fee }
}
