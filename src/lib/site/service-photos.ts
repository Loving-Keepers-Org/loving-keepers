import type { StaticImageData } from "next/image"
import careAtHome from "@/assets/photos/care-at-home.jpg"
import child from "@/assets/photos/child.jpg"
import extraNeeds from "@/assets/photos/extra-needs.jpg"
import newMother from "@/assets/photos/new-mother.jpg"
import olderParents from "@/assets/photos/older-parents.jpg"
import parentInLagos from "@/assets/photos/parent-in-lagos.jpg"

// One photo per service, for booking summaries. Anything new falls back to care at home.
const PHOTOS: Record<string, StaticImageData> = {
  domestic_help: careAtHome,
  companionship: olderParents,
  childcare: child,
  appointment_accompaniment: parentInLagos,
  postpartum: newMother,
  special_needs_companion: extraNeeds,
}

export function servicePhoto(code: string | undefined): StaticImageData {
  return (code && PHOTOS[code]) || careAtHome
}
