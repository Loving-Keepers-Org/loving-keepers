import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Loving Keepers – trusted caregivers for your family in Nigeria"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({
    title: "Trusted caregivers for your family",
    line: "Book vetted caregivers in Nigeria by the day, week or month.",
  })
}
