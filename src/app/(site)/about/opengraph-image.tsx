import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Care you can see, from people you can trust"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Care you can see, from people you can trust", line: "Vetted, independent caregivers in Nigeria, each checked by our team before their first booking." })
}
