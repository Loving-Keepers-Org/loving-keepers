import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Loving Keepers blog"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Guides to care at home", line: "Practical advice for families arranging care in Nigeria." })
}
