import { SERVICE_DETAIL, serviceCodeForSlug } from "@/content/services"
import { getPublicRates } from "@/lib/public/rates"
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "A Loving Keepers service"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const code = serviceCodeForSlug(slug)
  const rates = await getPublicRates()
  const service = rates?.services.find((s) => s.code === code)
  return ogImage({ title: service?.name ?? "Our services", line: (code && SERVICE_DETAIL[code]?.summary) || "Screened caregivers at home, across Nigeria." })
}
