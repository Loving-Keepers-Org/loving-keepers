import type { StaticImageData } from "next/image"
import careAtHome from "@/assets/photos/family-care.jpg"
import childcare from "@/assets/photos/childcare.jpg"
import domesticHelp from "@/assets/photos/domestic-help.jpg"
import elderlyCompanionship from "@/assets/photos/elderly-companionship.jpg"
import hospitalAccompaniment from "@/assets/photos/hospital-accompaniment.jpg"
import motherAndBaby from "@/assets/photos/mother-and-baby.jpg"
import specialNeeds from "@/assets/photos/special-needs.jpg"

// One photo per service, for booking summaries. Anything new falls back to care at home.
const PHOTOS: Record<string, StaticImageData> = {
  domestic_help: domesticHelp,
  companionship: elderlyCompanionship,
  personal_care: careAtHome,
  childcare,
  appointment_accompaniment: hospitalAccompaniment,
  postpartum: motherAndBaby,
  special_needs_companion: specialNeeds,
  // Care packages use the photo of their main service.
  home_support: careAtHome,
  new_baby_bundle: motherAndBaby,
  special_needs_family: specialNeeds,
  parent_care_plan: elderlyCompanionship,
}

export function servicePhoto(code: string | undefined): StaticImageData {
  return (code && PHOTOS[code]) || careAtHome
}
