import { getPublicRates } from "@/lib/public/rates"
import { SERVICE_GROUPS } from "@/content/services"
import { formatNaira } from "@/lib/money"
import { HeaderBar } from "./header-bar"
import type { MenuIcon, ServiceGroupMenu } from "./links"

export const primaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border-2 border-foreground bg-surface px-5 font-bold text-foreground transition-[background-color,transform] duration-150 hover:bg-mist active:translate-y-px"

const GROUP_ICON = (title: string): MenuIcon => (/older/i.test(title) ? "older" : /child|mother/i.test(title) ? "child" : "home")

// The Services menu lists each service with its live hourly rate, from the same rate card as the
// pages. If the rate card can't be read, the menu shows the groups and links without prices.
export async function SiteHeader() {
  const rates = await getPublicRates()
  const byCode = new Map((rates?.services ?? []).map((s) => [s.code, s]))
  const services: ServiceGroupMenu[] = SERVICE_GROUPS.map((g) => ({
    title: g.title,
    icon: GROUP_ICON(g.title),
    links: g.codes.flatMap((code) => {
      const s = byCode.get(code)
      return s ? [{ href: `/services#${code}`, label: s.name, meta: `${formatNaira(s.hourlyRateKobo)} an hour` }] : []
    }),
  }))
  return <HeaderBar services={services} />
}
