import { caregiverQuestions, faqGroups } from "@/content/faq"
import { getPublicRates } from "@/lib/public/rates"
import { SupportLauncher } from "./launcher"
import type { HelpGroup, QuickLink } from "./messenger"

// The help chat in the corner of the public site and the family and caregiver portals. Answers in its
// Help tab are the site's questions page; messages go to the admin console's inbox (/admin/inbox).

type Area = "site" | "family" | "caregiver"

const LINKS: Record<Area, QuickLink[]> = {
  site: [
    { href: "/book", label: "Book care" },
    { href: "/how-it-works", label: "How booking works" },
    { href: "/services", label: "Services and prices" },
    { href: "/for-caregivers", label: "Work as a caregiver" },
  ],
  family: [
    { href: "/account/requests/new", label: "Ask for care" },
    { href: "/account", label: "Your requests and bookings" },
    { href: "/how-it-works", label: "How booking works" },
  ],
  caregiver: [
    { href: "/caregiver/offers", label: "Your offers" },
    { href: "/caregiver/availability", label: "Your availability" },
    { href: "/caregiver/earnings", label: "Your earnings" },
  ],
}

export async function SupportChat({ area }: { area: Area }) {
  const rates = await getPublicRates()
  const caregiver: HelpGroup = { title: "Working as a caregiver", items: caregiverQuestions(rates) }
  const help: HelpGroup[] = area === "caregiver" ? [caregiver] : area === "family" ? faqGroups(rates) : [...faqGroups(rates), caregiver]
  return <SupportLauncher help={help} links={LINKS[area]} />
}
