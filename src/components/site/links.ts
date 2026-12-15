// Public site navigation. Sections of the home page until each gets its own page (build step 12).
export const NAV = [
  { href: "/#services", label: "Services and prices" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#safety", label: "Safety" },
  { href: "/#for-caregivers", label: "For caregivers" },
] as const

export const BOOK_CARE_HREF = "/sign-up"
export const BECOME_CAREGIVER_HREF = "/sign-up?as=caregiver"
