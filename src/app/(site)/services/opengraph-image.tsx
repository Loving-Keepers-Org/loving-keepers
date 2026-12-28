import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Services and prices"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Our services", line: "Elderly care, personal care, childcare, mother and baby, special needs, daily living and hospital support." })
}
