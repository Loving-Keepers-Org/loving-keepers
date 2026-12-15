import type { Metadata } from "next"
import { CallToAction, CancellationList, CheckList, H2, MoreLink, PageIntro, Section } from "@/components/site/blocks"
import { formatNaira } from "@/lib/money"
import { getPublicRates, percent } from "@/lib/public/rates"

export const revalidate = 600

export const metadata: Metadata = {
  title: "How booking works | Loving Keepers",
  description:
    "From request to visit: tell us who needs care, a coordinator sends you 1 to 3 checked caregivers, you choose and pay, and you follow every visit.",
  alternates: { canonical: "/how-it-works" },
}

export default async function HowItWorksPage() {
  const rates = await getPublicRates()

  const steps = [
    {
      title: "Create an account and tell us who the care is for",
      body: "Add the person who needs care: their age, needs, routines and what helps them. For special-needs care, you fill in their Special Needs Support Passport, which only their assigned caregiver sees.",
    },
    {
      title: "Send your request",
      body: rates
        ? `Choose the service, the area, the days and the times. You see the full price, with the fee, before you send it. Bookings are at least ${rates.minHours} hours and start at least ${rates.minLeadTimeHours} hours after you ask.`
        : "Choose the service, the area, the days and the times. You see the full price, with the fee, before you send it.",
    },
    {
      title: "A coordinator sends you 1 to 3 caregivers",
      body: "We shortlist checked caregivers who are approved for that service, live nearby and are free for all your times. We ring them to confirm, then send you their profiles. For postpartum, special-needs, overnight and live-in care, the coordinator talks with you first.",
    },
    {
      title: "Choose your caregiver and pay",
      body: "Pay by card or bank transfer through Paystack. The booking is confirmed as soon as the payment goes through, and you and the caregiver both get the booking summary.",
    },
    {
      title: "On the day",
      body: "The caregiver checks in when they arrive and checks out when they leave, with the time and place recorded. You, and anyone you have added, can see each visit.",
    },
    {
      title: "After the visit",
      body: rates
        ? `You have ${rates.reviewWindowHours} hours to confirm the visit went well, or tell us about a problem. Then you can rate the caregiver. The caregiver is paid once the visit is confirmed or the time has passed with no problem raised.`
        : "You confirm the visit went well, or tell us about a problem, and then rate the caregiver. The caregiver is paid once the visit is confirmed.",
    },
  ]

  return (
    <>
      <PageIntro title="How booking works">
        <p>
          You tell us who needs care and when. A coordinator finds and confirms the right caregiver. You choose, pay and
          follow every visit from your phone.
        </p>
      </PageIntro>

      <Section>
        <ol className="flex max-w-4xl flex-col gap-12">
          {steps.map((s, i) => (
            <li key={s.title} className="grid gap-3 sm:grid-cols-[5rem_1fr] sm:gap-6">
              <span aria-hidden className="font-heading text-5xl leading-none font-extrabold text-muted-foreground">
                {i + 1}
              </span>
              <div>
                <h2 className="text-2xl sm:text-3xl">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h2>
                <p className="mt-3 max-w-[60ch] text-lg text-muted-foreground">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-12">
          <MoreLink href="/services">See services and prices</MoreLink>
        </div>
      </Section>

      <Section id="from-abroad" className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Booking for a parent in Lagos from abroad</H2>
          <div className="flex flex-col gap-5 text-lg">
            <p>
              If you live in London, Houston or Toronto and your parent is at home in Lagos, everything works from your
              phone.
            </p>
            <CheckList
              items={[
                "Add your relative's address in Lagos and a local emergency contact",
                "Record your relative's agreement to care, or your authority to arrange it for them",
                "Add brothers, sisters or a neighbour as contacts who can see visit updates",
                rates
                  ? `Pay by international card (${percent(rates.familyFeeBps.international)} fee)`
                  : "Pay by international card",
                rates
                  ? `A one-time care assessment fee of ${formatNaira(rates.careAssessmentFeeKobo)}, taken off your first booking`
                  : "A one-time care assessment fee, taken off your first booking",
              ]}
            />
          </div>
        </div>
      </Section>

      <Section id="care-circle">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Keep the family in the loop</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              Add the people who should know how care is going. They see the visit record for the person you name, with
              check-in and check-out times.
            </p>
            <p className="text-muted-foreground">
              They can&apos;t pay or change bookings unless you give them that right, and they only see the people you
              choose.
            </p>
          </div>
        </div>
      </Section>

      <Section id="if-plans-change" className="bg-surface">
        <H2>If plans change or something goes wrong</H2>
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="text-2xl">You need to cancel</h3>
            <div className="mt-4 text-lg">
              {rates?.familyCancellation.length ? (
                <CancellationList rules={rates.familyCancellation} />
              ) : (
                <p>The cancellation terms are shown before you pay.</p>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-8 text-lg">
            <div>
              <h3 className="text-2xl">The caregiver can&apos;t come</h3>
              <p className="mt-3">
                Our coordinator is alerted straight away and offers you a replacement or a full refund.
              </p>
            </div>
            <div>
              <h3 className="text-2xl">You&apos;re not happy with a visit</h3>
              <p className="mt-3">
                Tell us within the review time. The caregiver&apos;s pay for the part in question is held while a
                coordinator looks into it and records a decision. The rest is paid as normal.
              </p>
            </div>
            <div>
              <h3 className="text-2xl">There is an emergency</h3>
              <p className="mt-3">
                The caregiver or you can press the emergency button in the app, which alerts our coordinator and your emergency
                contact. In a medical emergency, call 112 first.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Tell us who needs care"
        body="You see the price before you send your request, and you only pay once you have chosen your caregiver."
      />
    </>
  )
}
