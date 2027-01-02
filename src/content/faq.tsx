import Link from "next/link"
import { CancellationList, type QA } from "@/components/site/blocks"
import { formatNaira } from "@/lib/money"
import { percent, type PublicRates } from "@/lib/public/rates"
import { payoutSentence } from "@/lib/payout-timing"

// Questions and answers for the public site. Numbers come from the rate card; when it can't be
// loaded, answers that depend on it are left out rather than guessed.

export type QAGroup = { title: string; items: QA[] }

export function faqGroups(rates: PublicRates | null): QAGroup[] {
  const about: QA[] = [
    {
      q: "What is Loving Keepers?",
      a: "Loving Keepers connects families with screened and suitable caregivers for different home-care and support needs.",
    },
    {
      q: "What types of care do you provide?",
      a: (
        <>
          Elderly care, personal care assistance, childcare, mother and baby support, special-needs support, domestic and
          daily living assistance, hospital accompaniment and bedside companionship, and custom caregiver placement.{" "}
          <Link href="/services">See every service</Link>.
        </>
      ),
    },
    {
      q: "Where do you operate?",
      a: (
        <>
          We open an area once enough caregivers there have passed our checks.{" "}
          <Link href="/care-in">See the areas open now</Link>. If yours isn&apos;t listed, start a request and choose it: you
          can join the waiting list and we&apos;ll email you when it opens.
        </>
      ),
    },
    {
      q: "Are the caregivers employed by Loving Keepers?",
      a: "No. They are independent providers who have passed our screening and agreed to our standards. We find them for you, confirm each match, handle payment and support both sides on every booking.",
    },
  ]

  const booking: QA[] = [
    {
      q: "How do I book a caregiver?",
      a: (
        <>
          Send a care request through our website. For everyday care, you then see checked caregivers who are free at your times and choose one. For sensitive care, such as personal care or special-needs care, our team reviews your needs and contacts you first.{" "}
          <Link href="/how-it-works">How it works</Link>.
        </>
      ),
    },
    {
      q: "Can I book a caregiver for one day?",
      a: "Yes. Daily bookings are available, subject to caregiver availability and suitability. A day is one 8-hour daytime shift.",
    },
    {
      q: "Do you offer weekly and monthly care packages?",
      a: (
        <>
          Yes. We offer daily, weekly and monthly arrangements. <Link href="/pricing">See every price</Link>.
        </>
      ),
    },
    {
      q: "Are transport costs included?",
      a: "The caregiver covers their own journey to and from the agreed place of work. If the care needs them to travel somewhere else, you pay that cost, discussed and agreed in advance.",
    },
    ...(rates
      ? [
          {
            q: "Are there any other fees?",
            a: `A payment and protection fee of ${percent(rates.familyFeeBps.local)} is added to the service price (${percent(rates.familyFeeBps.international)} for cards issued outside Nigeria). For bookings from abroad and special-needs care there is a one-time care assessment fee of ${formatNaira(rates.careAssessmentFeeKobo)}, taken off your first booking. You see every amount before you pay.`,
          },
        ]
      : []),
    {
      q: "How do I pay?",
      a: "By card or bank transfer through Paystack, once your caregiver is agreed. You see the service price, the fee and the total before you pay.",
    },
    {
      q: "Can I request a caregiver with specific training?",
      a: "Yes. Say what training or experience you need in your request. We review it and confirm whether a suitable caregiver is available.",
    },
    {
      q: "Can I request the same caregiver again?",
      a: "A caregiver who has cared for your family before ranks higher among the caregivers you can choose from, as long as they are free at your times. We can't guarantee a particular caregiver will always be available.",
    },
    {
      q: "What if the caregiver I choose doesn't accept?",
      a: "We offer the booking to the next caregiver on your list, at the same price, and tell you. If nobody on your list can take it, our team finds another suitable caregiver or refunds you in full.",
    },
    {
      q: "What if the caregiver can't come?",
      a: "Our team is alerted straight away and offers you a replacement caregiver or a full refund.",
    },
    ...(rates?.familyCancellation.length ? [{ q: "What if I need to cancel?", a: <CancellationList rules={rates.familyCancellation} /> }] : []),
    ...(rates
      ? [
          {
            q: "What if something goes wrong on a visit?",
            a:
              rates.paymentMode === "hold_and_release"
                ? `You have ${rates.reviewWindowHours} hours after each visit to confirm it or tell us about a problem. If you raise a problem, the caregiver's pay for the part in question is held while our team looks into it, and the rest is paid as normal.`
                : `You have ${rates.reviewWindowHours} hours after each visit to confirm it or tell us about a problem. Our team looks into it, talks to you and the caregiver, and decides. If part of the price should come back to you, we refund it to the card or account you paid with.`,
          },
        ]
      : []),
  ]

  const verification: QA[] = [
    {
      q: "Are your caregivers verified?",
      a: (
        <>
          Our screening includes identity checks, review of relevant qualifications and training documents, an experience
          assessment and other checks suited to the role. <Link href="/safety">Our screening process</Link>.
        </>
      ),
    },
    {
      q: "Do you verify training certificates?",
      a: "Yes. We ask for relevant certificates and take steps to verify them with the institution or organisation that issued them, where possible.",
    },
    {
      q: "Are your caregivers nurses or doctors?",
      a: "No. They are not doctors, nurses or medical specialists. They provide caregiving, companionship and non-clinical practical support only.",
    },
    {
      q: "Who sees my family's details?",
      a: "Only our team and the caregiver you book. The caregiver sees the exact address and care notes only once the booking is confirmed and paid, and the Special Needs Support Passport only for bookings they are assigned to.",
    },
  ]

  const medical: QA[] = [
    {
      q: "Do you provide special-needs care?",
      a: "We consider each special-needs request on its own. The caregiver's relevant training, experience and suitability must match the person's needs before an arrangement can be confirmed.",
    },
    {
      q: "Do your caregivers provide medical treatment or therapy?",
      a: "No. Please don't ask caregivers to carry out procedures, give treatment or medical advice, or perform clinical duties. For these, engage an appropriately qualified and registered healthcare professional.",
    },
    {
      q: "Can I arrange a caregiver for someone in hospital?",
      a: (
        <>
          Yes. We offer non-clinical appointment accompaniment and bedside companionship, subject to the hospital&apos;s
          rules and caregiver availability. <Link href="/services/hospital-support">Hospital support</Link>.
        </>
      ),
    },
    {
      q: "Do you provide 24-hour hospital companionship?",
      a: "Yes, subject to availability. It needs two caregivers working separate 12-hour shifts. One caregiver is never expected to work for 24 hours straight.",
    },
  ]

  const placement: QA[] = [
    {
      q: "Can I request a long-term or live-in caregiver?",
      a: (
        <>
          Yes. Our <Link href="/custom-placement">custom caregiver placement</Link> service covers long-term, live-in,
          direct employment and relocation arrangements.
        </>
      ),
    },
    {
      q: "How much does custom placement cost?",
      a: "It starts from ₦150,000 as a one-time recruitment and placement fee. The caregiver's salary and any actual relocation or transport costs are separate. Complex requests may be quoted separately.",
    },
  ]

  const circle: QA[] = [
    {
      q: "Can I arrange care for my parent or relative from outside Nigeria?",
      a: (
        <>
          Yes. You can book and pay from anywhere, and <Link href="/contact?reason=care_circle">contact us</Link> to discuss the communication
          support available through Family Care Circle.
        </>
      ),
    },
    {
      q: "Will I receive updates about my loved one?",
      a: "Ordinary service communication is included. Extra scheduled updates may be available through Family Care Circle, to authorised family contacts only.",
    },
  ]

  return [
    { title: "About Loving Keepers", items: about },
    { title: "Booking and pricing", items: booking },
    { title: "Caregiver verification", items: verification },
    { title: "Special needs and medical support", items: medical },
    { title: "Custom caregiver placement", items: placement },
    { title: "Family Care Circle", items: circle },
  ]
}

export function caregiverQuestions(rates: PublicRates | null): QA[] {
  return [
    {
      q: "Am I employed by Loving Keepers?",
      a: "No. You work as an independent provider. You choose your services, areas and hours, and you accept or decline each offer. You sign our provider agreement once you are approved.",
    },
    {
      q: "What documents do I need to apply?",
      a: "A valid government ID, a caregiver certificate, a current Basic Life Support (BLS) certificate and two references. A police character certificate is optional, but caregivers who provide one have a higher chance of being hired. You can apply for one online on the Nigeria Police Force portal, possap.gov.ng. The application form links to it.",
    },
    {
      q: "Does it cost anything to apply?",
      a: "No. Applying and the checks are free.",
    },
    {
      q: "Does joining guarantee bookings?",
      a: "No. Being accepted into the network doesn't guarantee immediate or continuous bookings. We match caregivers to requests based on suitability and availability.",
    },
    {
      q: "When and how am I paid?",
      a: rates
        ? payoutSentence(rates.payoutDelayHours)
        : "To your own bank account through Paystack, shortly after you check out, as long as the family hasn't reported a problem. Weekly and monthly bookings are paid after your last visit of the week or month.",
    },
    {
      q: "What do I see before accepting a booking?",
      a: "The area, the duties, the hours, what you will be paid, the cancellation terms and our team's contact. You decide with all of that in front of you.",
    },
    {
      q: "What if a family cancels late?",
      a: "Depending on how late they cancel, you receive part of the service price for keeping the time free. The rules are the same for every booking and shown before you accept.",
    },
    {
      q: "What if I can't make a booking?",
      a: "Tell our team as early as possible so we can find a replacement. Late cancellations and missed visits count against your reliability, and repeated ones lead to a review of your account.",
    },
  ]
}
