import Link from "next/link"
import type { QA } from "@/components/site/blocks"
import { faqGroups } from "@/content/faq"
import type { PublicRates } from "@/lib/public/rates"

// Shared words for the service and "care in" pages. Facts only, matching how booking really works.

export const BOOKING_STEPS: { title: string; body: string }[] = [
  {
    title: "Tell us what you need",
    body: "Choose the service, the days and hours, and where the care happens. It takes a few minutes and you can save and come back.",
  },
  {
    title: "Choose your caregiver",
    body: "For everyday care, you see checked caregivers who are free at your times and pick one. For sensitive care, our team reviews your needs and contacts you first.",
  },
  {
    title: "Pay securely and get started",
    body: "Pay by card or bank transfer through Paystack once your caregiver is agreed. You see every amount before you pay.",
  },
]

const PICK = [
  "How do I book a caregiver?",
  "Can I book a caregiver for one day?",
  "Are there any other fees?",
  "Are the caregivers employed by Loving Keepers?",
  "Are your caregivers nurses or doctors?",
  "What if the caregiver can't come?",
]

/** A short set of common questions, taken from the FAQ so the answers never drift apart. */
export function commonQuestions(rates: PublicRates | null, extra: QA[] = []): QA[] {
  const all = faqGroups(rates).flatMap((g) => g.items)
  return [...extra, ...PICK.flatMap((q) => all.filter((i) => i.q === q))]
}

export function ServedPlacesNote() {
  return (
    <>
      Not on the list? Start a request and choose your area: if we can&apos;t serve it yet, you can join the waiting
      list and we&apos;ll email you when it opens. <Link href="/care-in">See every place we serve</Link>.
    </>
  )
}
