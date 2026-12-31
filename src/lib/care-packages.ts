// Care packages: monthly plans that combine services, done by one caregiver who is approved for
// each. The database holds the same lists (services.components, migration 20261231000017) and is
// what matching uses; this copy lets pages and forms apply the rules of the services inside.

export const CARE_PACKAGE_PARTS: Record<string, readonly string[]> = {
  home_support: ["personal_care", "domestic_help"],
  new_baby_bundle: ["postpartum", "domestic_help"],
  special_needs_family: ["special_needs_companion", "domestic_help"],
  parent_care_plan: ["companionship", "appointment_accompaniment"],
}

export const SPECIAL_NEEDS_SERVICE = "special_needs_companion"

export const isCarePackage = (code: string | null | undefined) => !!code && code in CARE_PACKAGE_PARTS

/** The services a service stands for: itself, or the services a care package includes. */
export function serviceParts(code: string | null | undefined): readonly string[] {
  if (!code) return []
  return CARE_PACKAGE_PARTS[code] ?? [code]
}

export const includesService = (code: string | null | undefined, part: string) => serviceParts(code).includes(part)

/** Special-needs care, alone or in a package: needs the Support Passport and the care assessment. */
export const includesSpecialNeeds = (code: string | null | undefined) => includesService(code, SPECIAL_NEEDS_SERVICE)
