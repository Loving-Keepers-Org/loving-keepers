import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "Loving Keepers – trusted caregivers for your family in Nigeria"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return ogImage({
    title: "Care you can trust. People who truly care.",
    line: "Screened, trained and suitable caregivers for families in Nigeria.",
  })
}
