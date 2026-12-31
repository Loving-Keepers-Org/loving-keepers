// The application wizard: a real sequence, so steps are numbered.

export const STEPS = [
  { slug: "about", title: "About you", needs: ["full_name", "date_of_birth", "home_area", "languages", "years_experience", "age_groups", "photo"] },
  { slug: "services", title: "Services and travel", needs: ["services"] },
  { slug: "availability", title: "When you can work", needs: ["availability"] },
  { slug: "documents", title: "Documents and references", needs: ["id_document", "caregiver_certificate", "bls_certificate", "references", "check_consent"] },
  { slug: "review", title: "Check and send", needs: [] },
] as const

export type StepSlug = (typeof STEPS)[number]["slug"]

export const MISSING_LABEL: Record<string, string> = {
  full_name: "Your full name",
  date_of_birth: "Your date of birth",
  home_area: "The area you live in",
  languages: "The languages you speak",
  years_experience: "Your years of experience",
  age_groups: "The age groups you care for",
  photo: "A clear photo of your face",
  services: "At least one service",
  availability: "Your weekly working times",
  id_document: "A government ID",
  caregiver_certificate: "Your caregiver certificate",
  bls_certificate: "Your Basic Life Support certificate",
  references: "Two references",
  check_consent: "Your agreement to background checks",
}

export function stepHref(slug: StepSlug): string {
  return `/caregiver/application/${slug}`
}

export function stepIsDone(slug: StepSlug, missing: readonly string[]): boolean {
  const step = STEPS.find((s) => s.slug === slug)!
  return step.needs.every((n) => !missing.includes(n))
}

export function nextStep(slug: StepSlug): StepSlug | null {
  const i = STEPS.findIndex((s) => s.slug === slug)
  return STEPS[i + 1]?.slug ?? null
}
