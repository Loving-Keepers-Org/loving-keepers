import Link from "next/link"
import { CancellationList, type QA } from "@/components/site/blocks"
import { formatNaira } from "@/lib/money"
import { percent, type PublicRates } from "@/lib/public/rates"

// Questions and answers for the public site. Numbers come from the rate card; when it can't be
// loaded, answers that depend on it are left out rather than guessed.

export type QAGroup = { title: string; items: QA[] }

export function faqGroups(rates: PublicRates | null): QAGroup[] {
  const booking: QA[] = [
    {
      q: "Are the caregivers employed by Loving Keepers?",
      a: "No. They are independent providers who have passed our checks and agreed to our standards. We find them for you, confirm each match, handle payment and support both sides on every booking.",
    },
    {
      q: "How quickly can I get a caregiver?",
      a: rates
        ? `Bookings start at least ${rates.minLeadTimeHours} hours after you send the request, so a coordinator has time to find and confirm the right person. If you need someone sooner, say so in your request and a coordinator will tell you what is possible.`
        : "Send your request as early as you can, so a coordinator has time to find and confirm the right person.",
    },
    {
      q: "Can I choose the caregiver?",
      a: "Yes. A coordinator sends you 1 to 3 caregivers who fit your request, with their profiles, and you choose. You can also ask for the same caregiver again on later bookings.",
    },
    {
      q: "What if the caregiver can't come?",
      a: "Our coordinator is alerted straight away and offers you a replacement caregiver or a full refund.",
    },
    {
      q: "Can I book for a relative while I live abroad?",
      a: (
        <>
          Yes. You can book and pay from anywhere. Enter their address in Nigeria and a local emergency contact.
          You can also invite relatives to see visit updates. <Link href="/how-it-works#from-abroad">How booking from abroad works</Link>.
        </>
      ),
    },
    {
      q: "Where do you work?",
      a: (
        <>
          We offer home care in selected areas of Nigeria.{" "}
          {rates?.areas.length ? (
            <Link href="/services#estimate">Check your area in the price estimator</Link>
          ) : (
            "Contact us to check availability in your area."
          )}
        </>
      ),
    },
  ]

  const money: QA[] = [
    {
      q: "How much does it cost?",
      a: (
        <>
          Each service has a daily, weekly and monthly price. A day is one 8-hour daytime shift.{" "}
          <Link href="/services">See every price and estimate your total</Link>.
        </>
      ),
    },
    ...(rates
      ? [
          {
            q: "Are there any other fees?",
            a: `A payment and protection fee of ${percent(rates.familyFeeBps.local)} is added to the service price (${percent(rates.familyFeeBps.international)} for cards issued outside Nigeria). The caregiver covers their own journey to and from the place of work; travel somewhere else during the care is agreed with you in advance and paid by you. For bookings from abroad and special-needs care there is a one-time care assessment fee of ${formatNaira(rates.careAssessmentFeeKobo)}, taken off your first booking. You see every amount before you pay.`,
          },
        ]
      : []),
    {
      q: "How do I pay?",
      a: "By card or bank transfer through Paystack, after you have chosen your caregiver. You see the service price, the fee and the total before you pay.",
    },
    ...(rates?.familyCancellation.length
      ? [{ q: "What if I need to cancel?", a: <CancellationList rules={rates.familyCancellation} /> }]
      : []),
    ...(rates
      ? [
          {
            q: "What if something goes wrong on a visit?",
            a:
              rates.paymentMode === "hold_and_release"
                ? `You have ${rates.reviewWindowHours} hours after each visit to confirm it or tell us about a problem. If you raise a problem, the caregiver's pay for the part in question is held while a coordinator looks into it, and the rest is paid as normal.`
                : `You have ${rates.reviewWindowHours} hours after each visit to confirm it or tell us about a problem. A coordinator looks into it, talks to you and the caregiver, and decides. If part of the price should come back to you, we refund it to the card or account you paid with.`,
          },
        ]
      : []),
  ]

  const safety: QA[] = [
    {
      q: "How do you check caregivers?",
      a: (
        <>
          We check their ID and address, call two references, and they pass an interview and a practical assessment.
          Each service they offer is approved on its own. <Link href="/safety">Read how we keep care safe</Link>.
        </>
      ),
    },
    {
      q: "Who sees my family's details?",
      a: "Only our coordinators and the caregiver you book. The caregiver sees the exact address and care notes only once the booking is confirmed and paid, and the Special Needs Support Passport only for bookings they are assigned to.",
    },
    {
      q: "Do you offer nursing or medical care?",
      a: "No. Our caregivers give everyday care, company and help at home. For nursing or medical care, please speak to a licensed provider.",
    },
  ]

  return [
    { title: "Booking care", items: booking },
    { title: "Prices and payment", items: money },
    { title: "Safety and privacy", items: safety },
  ]
}

export function caregiverQuestions(rates: PublicRates | null): QA[] {
  return [
    {
      q: "Am I employed by Loving Keepers?",
      a: "No. You work as an independent provider. You choose your services, areas and hours, and you accept or decline each offer. You sign our provider agreement once you are approved.",
    },
    {
      q: "Does it cost anything to apply?",
      a: "No. Applying and the checks are free.",
    },
    {
      q: "When and how am I paid?",
      a: rates
        ? `To your own bank account through Paystack, ${rates.payoutDelayHours} hours after you check out of a visit, as long as the family hasn't reported a problem.`
        : "To your own bank account through Paystack, after each visit, as long as the family hasn't reported a problem.",
    },
    {
      q: "What do I see before accepting a booking?",
      a: "The area, the duties, the hours, what you will be paid, how transport works, the cancellation terms and the coordinator's contact. You decide with all of that in front of you.",
    },
    {
      q: "What if a family cancels late?",
      a: "Depending on how late they cancel, you receive part of the service price for keeping the time free. The rules are the same for every booking and shown before you accept.",
    },
    {
      q: "What if I can't make a booking?",
      a: "Tell your coordinator as early as possible so they can find a replacement. Late cancellations and missed visits count against your reliability, and repeated ones lead to a review of your account.",
    },
  ]
}
