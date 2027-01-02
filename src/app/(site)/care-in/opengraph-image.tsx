import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Where Loving Keepers provides care"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Where we provide care", line: "Screened caregivers at home, in the areas open across Nigeria." })
}
