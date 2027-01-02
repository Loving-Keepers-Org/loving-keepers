import { formatNaira } from "@/lib/money"
import type { PublicRates } from "@/lib/public/rates"

/** The plans that can be booked for one service, cheapest kind first. */
export function servicePlans(rates: PublicRates, code: string) {
  const order = { shift: 0, weekly: 1, monthly: 2 } as Record<string, number>
  return rates.packages
    .filter((p) => p.serviceCode === code || p.serviceCode === null)
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.priceKobo - b.priceKobo)
}

export function ServicePlans({ rates, code }: { rates: PublicRates; code: string }) {
  const plans = servicePlans(rates, code)
  if (!plans.length) return <p className="text-muted-foreground">Our team prices this with you. Start a request to get a price.</p>
  return (
    <table className="w-full max-w-2xl text-left">
      <caption className="sr-only">Plans and prices</caption>
      <tbody>
        {plans.map((p) => (
          <tr key={p.code} className="border-b border-border first:border-t-2 first:border-t-foreground">
            <th scope="row" className="py-4 pr-4 font-normal">
              {p.name}
              {p.needsReview && <span className="block text-base text-muted-foreground">Agreed with our team first</span>}
            </th>
            <td className="py-4 text-right align-top font-bold whitespace-nowrap tabular-nums">{formatNaira(p.priceKobo)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
