import { findOpenState, stateLabel } from "@/lib/seo/areas"
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Home care in this area"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ state: string; lga: string }> }) {
  const p = await params
  const state = await findOpenState(p.state)
  const lga = state?.lgas.find((l) => l.slug === p.lga)
  return ogImage({
    title: lga && state ? `Home care in ${lga.name}` : "Where we provide care",
    line: lga && state ? `${lga.name}, ${stateLabel(state.state)}. Elderly care, childcare, mother and baby, hospital support and more.` : "Screened caregivers at home across Nigeria.",
  })
}
