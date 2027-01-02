import { serviceCodeForSlug } from "@/content/services"
import { getPublicRates } from "@/lib/public/rates"
import { findOpenState, listNames, stateLabel } from "@/lib/seo/areas"
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "A Loving Keepers service in this state"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ slug: string; state: string }> }) {
  const p = await params
  const code = serviceCodeForSlug(p.slug)
  const [rates, state] = await Promise.all([getPublicRates(), findOpenState(p.state)])
  const service = rates?.services.find((s) => s.code === code)
  return ogImage({
    title: service && state ? `${service.name} in ${stateLabel(state.state)}` : "Our services",
    line: state ? `Screened caregivers in ${listNames(state.lgas.map((l) => l.name))}.` : "Screened caregivers at home across Nigeria.",
  })
}
