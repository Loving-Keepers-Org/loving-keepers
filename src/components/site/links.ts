// Public site navigation.
export const NAV = [
  { href: "/services", label: "Services and prices" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/safety", label: "Safety" },
  { href: "/for-caregivers", label: "For caregivers" },
] as const

export const MORE = [
  { href: "/faq", label: "Questions" },
  { href: "/about", label: "About us" },
] as const

export const LEGAL = [
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/cookies", label: "Cookie notice" },
] as const

export const BOOK_CARE_HREF = "/book"
export const BECOME_CAREGIVER_HREF = "/sign-up?as=caregiver"

// The header's dropdowns. Icons are named here and drawn by the header (client) component.
export type MenuIcon = "older" | "child" | "home" | "steps" | "abroad" | "circle" | "questions" | "about" | "why" | "pay" | "apply" | "login" | "prices" | "estimate" | "packages"
export type MenuLink = { href: string; label: string; description?: string; meta?: string; icon?: MenuIcon }
export type ServiceGroupMenu = { title: string; icon: MenuIcon; links: MenuLink[] }

export const SERVICES_SIDE: MenuLink[] = [
  { href: "/services", label: "All services and prices", description: "What each service includes", icon: "prices" },
  { href: "/services#estimate", label: "Price estimator", description: "See the full price for your days", icon: "estimate" },
  { href: "/services#packages", label: "Weekly and monthly packages", description: "Regular care at a set price", icon: "packages" },
]

export const HOW_IT_WORKS_MENU: MenuLink[] = [
  { href: "/how-it-works", label: "How booking works", description: "From your request to the first visit", icon: "steps" },
  { href: "/how-it-works#from-abroad", label: "Booking from abroad", description: "Arrange care for a parent in Nigeria", icon: "abroad" },
  { href: "/how-it-works#care-circle", label: "Family care circle", description: "Let relatives follow each visit", icon: "circle" },
  { href: "/faq", label: "Questions", description: "Payments, cancelling, what if plans change", icon: "questions" },
  { href: "/about", label: "About us", description: "Who we are and how we work", icon: "about" },
]

export const CAREGIVER_MENU: MenuLink[] = [
  { href: "/for-caregivers", label: "Work with us", description: "Choose your services, areas and hours", icon: "why" },
  { href: "/for-caregivers#pay", label: "Pay and requirements", description: "What you keep and what you need", icon: "pay" },
  { href: BECOME_CAREGIVER_HREF, label: "Apply to be a caregiver", description: "Free to register, saves as you go", icon: "apply" },
  { href: "/log-in?next=/caregiver", label: "Caregiver log in", description: "Your offers, visits and pay", icon: "login" },
]
