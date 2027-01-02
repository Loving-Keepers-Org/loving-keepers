import { getPublicRates } from "@/lib/public/rates"
import { SERVICE_GROUPS, serviceHref } from "@/content/services"
import { HeaderBar } from "./header-bar"
import type { MenuIcon, ServiceGroupMenu } from "./links"

export const primaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border-2 border-foreground bg-surface px-5 font-bold text-foreground transition-[background-color,transform] duration-150 hover:bg-mist active:translate-y-px"

const GROUP_ICON = (title: string): MenuIcon => (/older/i.test(title) ? "older" : /child|mother/i.test(title) ? "child" : "home")

// The Services menu lists each service from the same rate card as the pages. Care is priced by the
// day, week or month for any service, so the menu shows no per-service price.
export async function SiteHeader() {
  const rates = await getPublicRates()
  const byCode = new Map((rates?.services ?? []).map((s) => [s.code, s]))
  const services: ServiceGroupMenu[] = SERVICE_GROUPS.map((g) => ({
    title: g.title,
    icon: GROUP_ICON(g.title),
    links: g.codes.flatMap((code) => {
      const s = byCode.get(code)
      return s ? [{ href: serviceHref(code), label: s.name }] : []
    }),
  }))
  return <HeaderBar services={services} />
}
