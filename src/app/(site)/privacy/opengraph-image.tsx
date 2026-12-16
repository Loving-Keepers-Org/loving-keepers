import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Privacy notice"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Privacy notice", line: "What we hold about families and caregivers, who can see it, and your rights." })
}
