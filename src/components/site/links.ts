// Public site navigation.
export const NAV = [
  { href: "/services", label: "Our services" },
  { href: "/pricing", label: "Pricing" },
  { href: "/custom-placement", label: "Custom caregiver placement" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/safety", label: "Safety and trust" },
  { href: "/for-caregivers", label: "For caregivers" },
  { href: "/contact", label: "Contact us" },
] as const

export const MORE = [
  { href: "/faq", label: "Questions" },
  { href: "/about", label: "About us" },
  { href: "/blog", label: "Blog" },
  { href: "/care-in", label: "Where we provide care" },
] as const

export const LEGAL = [
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/cookies", label: "Cookie notice" },
] as const

export const BOOK_CARE_HREF = "/book"
export const BECOME_CAREGIVER_HREF = "/join"
/** The shared login page, worded for caregivers. Every account uses the same login; the role decides where it lands. */
export const CAREGIVER_LOGIN_HREF = "/log-in?as=caregiver"
/** Opens booking with hospital support chosen. */
export const HOSPITAL_SUPPORT_HREF = "/book?service=appointment_accompaniment"
export const CUSTOM_PLACEMENT_HREF = "/custom-placement"
export const PRICING_HREF = "/pricing"
export const CONTACT_HREF = "/contact"

// The header's dropdowns. Icons are named here and drawn by the header (client) component.
export type MenuIcon = "older" | "child" | "home" | "steps" | "abroad" | "circle" | "questions" | "about" | "why" | "pay" | "apply" | "login" | "prices" | "estimate" | "packages"
export type MenuLink = { href: string; label: string; description?: string; meta?: string; icon?: MenuIcon }
export type ServiceGroupMenu = { title: string; icon: MenuIcon; links: MenuLink[] }

export const SERVICES_SIDE: MenuLink[] = [
  { href: "/services", label: "All services", description: "What each service includes", icon: "prices" },
  { href: "/services#care-packages", label: "Care packages", description: "Combined monthly care, one caregiver", icon: "circle" },
  { href: "/services/hospital-support", label: "Hospital support", description: "Appointments and bedside company", icon: "packages" },
  { href: "/build-your-care", label: "Build your care", description: "Any mix of help, any schedule", icon: "steps" },
  { href: "/custom-placement", label: "Custom caregiver placement", description: "Long-term, live-in or relocation", icon: "home" },
  { href: "/pricing", label: "Pricing", description: "Daily, weekly and monthly prices", icon: "estimate" },
]

export const HOW_IT_WORKS_MENU: MenuLink[] = [
  { href: "/how-it-works", label: "How booking works", description: "From your request to the first visit", icon: "steps" },
  { href: "/how-it-works#from-abroad", label: "Booking from abroad", description: "Arrange care for a parent in Nigeria", icon: "abroad" },
  { href: "/how-it-works#care-circle", label: "Family Care Circle", description: "Extra updates for families far away", icon: "circle" },
  { href: "/care-in", label: "Where we provide care", description: "The areas open for bookings now", icon: "home" },
  { href: "/faq", label: "Questions", description: "Payments, cancelling, what if plans change", icon: "questions" },
  { href: "/blog", label: "Blog", description: "Guides and advice on care at home", icon: "about" },
  { href: "/about", label: "About us", description: "Who we are and how we work", icon: "about" },
]

export const CAREGIVER_MENU: MenuLink[] = [
  { href: "/for-caregivers", label: "Join our caregiver network", description: "Who we look for and how we screen", icon: "why" },
  { href: "/for-caregivers#who-can-apply", label: "Who can apply", description: "Experience, training and documents", icon: "pay" },
  { href: BECOME_CAREGIVER_HREF, label: "Join the caregiver waitlist", description: "Free, takes two minutes", icon: "apply" },
  { href: CAREGIVER_LOGIN_HREF, label: "Caregiver log in", description: "Your offers, visits and pay", icon: "login" },
]
