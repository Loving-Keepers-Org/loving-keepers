import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "How we keep care safe"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "How we keep care safe", line: "ID, address and reference checks, an interview and a practical assessment before anyone's first booking." })
}
