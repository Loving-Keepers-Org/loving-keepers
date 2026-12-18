import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Work as a caregiver in Nigeria"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Work as a caregiver in Nigeria", line: "Choose your services, areas and hours, see the pay before you accept, and get paid after each visit." })
}
