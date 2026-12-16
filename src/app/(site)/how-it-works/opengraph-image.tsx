import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "How booking works"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({ title: "How booking works", line: "Tell us who needs care, choose from caregivers a coordinator has checked, then pay and follow every visit." })
}
