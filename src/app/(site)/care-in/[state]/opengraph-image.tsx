import { findOpenState, listNames, stateLabel } from "@/lib/seo/areas"
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Home care in this state"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ state: string }> }) {
  const state = await findOpenState((await params).state)
  return ogImage({
    title: state ? `Home care in ${stateLabel(state.state)}` : "Where we provide care",
    line: state ? `Screened caregivers in ${listNames(state.lgas.map((l) => l.name))}.` : "Screened caregivers at home across Nigeria.",
  })
}
