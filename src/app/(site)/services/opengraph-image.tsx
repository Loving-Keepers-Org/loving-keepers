import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Services and prices"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Services and prices", line: "Hourly care, shifts, and weekly and monthly packages in Lagos, with the full price shown before you pay." })
}
