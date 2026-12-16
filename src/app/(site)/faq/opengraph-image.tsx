import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Questions families and caregivers ask"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "Questions families and caregivers ask", line: "Prices and fees, cancelling, payments, safety checks, privacy, booking from abroad and working as a caregiver." })
}
