import Link from "next/link"
import { CancellationList, feeSentence } from "@/components/site/blocks"
import { LegalPage, type LegalSection } from "@/components/site/legal"
import { COMPANY } from "@/content/company"
import { formatNaira } from "@/lib/money"
import { PLACEMENT_FEE_KIND_LABEL, PLACEMENT_FEE_KINDS } from "@/lib/placement-fee"
import { getPlacementTerms } from "@/lib/public/placement"
import { disputeSentence, getPublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Terms of use",
  description:
    "The terms for booking caregivers through Loving Keepers: accounts, booking, prices and fees, cancelling, problems after a visit, custom placements, and working with caregivers.",
  path: "/terms",
})

export default async function TermsPage() {
  const [rates, placement] = await Promise.all([getPublicRates(), getPlacementTerms()])
  const contact = COMPANY.email ? <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> : "the contact details at the foot of this page"

  const sections: LegalSection[] = [
    {
      id: "who",
      heading: "Who we are and what we do",
      body: (
        <>
          <p>
            Loving Keepers is run by {COMPANY.legalName}
            {COMPANY.cacNumber ? ` (${COMPANY.cacNumber})` : ""}
            {COMPANY.registeredAddress ? `, ${COMPANY.registeredAddress}` : ""}. In these terms, &quot;we&quot; and &quot;us&quot; means
            Loving Keepers, and &quot;you&quot; means the person using the site.
          </p>
          <p>
            We introduce families to independent caregivers, arrange the booking, take the payment and support both sides. Caregivers are
            self-employed providers, not our employees. When you book, the care is given by the caregiver you chose.
          </p>
          <p>
            Our caregivers give everyday care: company, help at home, childcare, accompanying people to appointments, postpartum support and
            special-needs companionship. They do not give nursing or medical care, injections or medicines beyond reminders. For those, use a
            licensed provider.
          </p>
        </>
      ),
    },
    {
      id: "account",
      heading: "Your account",
      body: (
        <ul>
          <li>You must be 18 or older to open an account.</li>
          <li>Give accurate details and keep them up to date, including the address where care happens and an emergency contact.</li>
          <li>Keep your password private. You are responsible for bookings made from your account.</li>
          <li>
            If you book care for someone else, you confirm that they agree to it, or that you have the legal authority to act for them. We record
            who gave that consent and when.
          </li>
          <li>
            People you add to your Family Care Circle see only what you allow, and only with the consent of the person receiving care.
          </li>
        </ul>
      ),
    },
    {
      id: "booking",
      heading: "Booking care",
      body: (
        <>
          <p>
            You tell us who needs care, what kind and when. You then see the caregivers who are approved for that service, cover your area
            and are free for every visit, and choose one. For sensitive care such as personal care, mother and baby support or special-needs care, for care packages and for custom quotes, our team
            reviews your request first and sends you a short list to choose from.
          </p>
          {rates && (
            <p>
              Care is booked by the day, week or month, up to {rates.maxAdvanceDays} days ahead. The first visit can start{" "}
              {rates.minLeadTimeHours} hours after you book at the earliest, or {rates.reviewLeadTimeHours} hours for care our team
              reviews first.
              {rates.careAssessmentFeeKobo > 0 &&
                ` Some requests, such as special-needs care and bookings from abroad, need a care assessment first, for a fee of ${formatNaira(rates.careAssessmentFeeKobo)}.`}
            </p>
          )}
          <p>
            The caregiver you choose is sent the booking and can accept or decline it. Your booking is confirmed only when your payment has
            been received. If they decline or do not answer in time, we offer the booking to the next caregiver on your list at the same
            price and tell you. If nobody on your list can take it, our team looks for another suitable caregiver, and if none can be
            found, you get a full refund.
          </p>
          <p>Any change to hours, duties or price is made in the app and paid for before the extra care happens.</p>
        </>
      ),
    },
    {
      id: "prices",
      heading: "Prices and payment",
      body: (
        <>
          <p>
            Prices are on the <Link href="/services">services and prices page</Link>. You see the service price, the fee and the total before
            you pay, and the price you pay is the price of your booking even if our prices change later.
          </p>
          {rates && <p>{feeSentence(rates)}</p>}
          <p>
            Payments are taken by Paystack by card or bank transfer. We do not see or store your full card number. Part of each payment goes
            to the caregiver and part to us as our commission.
          </p>
        </>
      ),
    },
    {
      id: "cancelling",
      heading: "Cancelling and refunds",
      body: (
        <>
          <p>If you cancel, what is refunded depends on how much notice you give before the start:</p>
          {rates?.familyCancellation.length ? (
            <CancellationList rules={rates.familyCancellation} />
          ) : (
            <p>The cancellation rules are shown on the services and prices page.</p>
          )}
          <p>If the caregiver cancels or does not arrive, you get a full refund or, if you prefer, another caregiver.</p>
          <p>
            Refunds go back through Paystack to the card or account you paid with. How long they take to show depends on your bank.
          </p>
        </>
      ),
    },
    {
      id: "after",
      heading: "After each visit",
      body: (
        <>
          <p>
            {rates ? `You have ${rates.reviewWindowHours} hours after the last visit` : "After the last visit you have a short time"} to
            confirm it went well or tell us about a problem in the app. {disputeSentence(rates)}
          </p>
          <p>If you do nothing in that time, the booking is treated as completed and the caregiver is paid.</p>
          <p>You can rate the caregiver. Ratings must be honest and about the care given.</p>
        </>
      ),
    },
    {
      id: "conduct",
      heading: "Safety and how we treat each other",
      body: (
        <ul>
          <li>Treat caregivers with respect and give them a safe place to work.</li>
          <li>Do not ask caregivers to do nursing or medical tasks, or work they did not agree to.</li>
          <li>
            In an emergency, call {rates?.emergencyNumber ?? "112"} first, then press the emergency button in the app so our team is
            alerted.
          </li>
          <li>We can suspend or close an account for abuse, harassment, false details or not paying.</li>
        </ul>
      ),
    },
    {
      id: "direct",
      heading: "Working with caregivers outside Loving Keepers",
      body: (
        <>
          <p>
            Book and pay for care with a caregiver you met through us in the app, so both of you are covered by these terms and our support.
          </p>
          {rates?.buyoutMonths ? (
            <p>
              If you want to employ a caregiver you met through us directly, tell us first. A fee of {rates.buyoutMonths}{" "}
              {rates.buyoutMonths === 1 ? "month" : "months"} of their pay applies.
            </p>
          ) : null}
        </>
      ),
    },
    {
      id: "placements",
      heading: "Custom placements",
      body: (
        <>
          <p>
            A <Link href="/custom-placement">custom placement</Link> is for a family who wants a dedicated caregiver to employ directly, for
            example a long-term, live-in or relocation arrangement. It is different from booking care by the day, week or month.
          </p>
          <ul>
            <li>Sending a placement enquiry does not confirm a placement. Our team reviews your needs and contacts you about the next steps.</li>
            <li>
              The placement fee is a one-time fee for each caregiver placed:{" "}
              {PLACEMENT_FEE_KINDS.map((k) => `${PLACEMENT_FEE_KIND_LABEL[k].toLowerCase()} ${formatNaira(placement.fees[k])}`).join(", ")}, with{" "}
              {formatNaira(placement.fees.urgent)} added for an urgent start within 7 days. The fee you pay is the one shown on your payment
              link.
            </li>
            <li>The fee is paid in full once you have chosen your caregiver, before they start.</li>
            <li>
              If the caregiver leaves or is not suitable within {placement.guaranteeDays} days of their start date, we find you a replacement
              at no extra charge.
            </li>
            <li>The fee is not refunded in cash once a caregiver has been placed.</li>
            <li>
              The fee is only for finding, checking and matching the caregiver, and for our follow-up. It does not include the caregiver&apos;s
              salary or any relocation or transport costs.
            </li>
            <li>
              You employ the caregiver directly and pay their salary yourself. Before the placement begins, you agree the employment terms,
              duties, working hours, accommodation and rest arrangements with them.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: "responsibility",
      heading: "What we are responsible for",
      body: (
        <>
          <p>
            We check caregivers as described on our <Link href="/safety">safety page</Link> before their first booking, approve each service
            they offer separately, and act on every problem you report. We cannot promise that a caregiver will never make a mistake.
          </p>
          <p>
            Nothing in these terms takes away rights you have under Nigerian law, including the Federal Competition and Consumer Protection
            Act 2018.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      heading: "Changes and the law that applies",
      body: (
        <>
          <p>
            We may update these terms. The date at the top shows the latest version, and a booking you have already paid for keeps the terms
            it was made under.
          </p>
          <p>These terms are governed by the laws of the Federal Republic of Nigeria, and the courts of Nigeria deal with any dispute.</p>
        </>
      ),
    },
    {
      id: "contact",
      heading: "Contact us",
      body: (
        <p>
          Questions about these terms: {contact}. How we use your information is in our <Link href="/privacy">privacy notice</Link>.
        </p>
      ),
    },
  ]

  return (
    <LegalPage
      title="Terms of use"
      intro={<p>The terms for using Loving Keepers to find and book a caregiver. Caregivers also sign a separate provider agreement.</p>}
      sections={sections}
    />
  )
}
