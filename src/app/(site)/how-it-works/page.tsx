import Link from "next/link"
import { CallToAction, CancellationList, CheckList, H2, MoreLink, PageIntro, Section } from "@/components/site/blocks"
import { formatNaira } from "@/lib/money"
import { disputeSentence, getPublicRates, percent } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "How it works",
  description:
    "How to arrange care with Loving Keepers: send a care request, choose from checked caregivers who are free at your times, pay, and care begins. Sensitive care is reviewed by our team first.",
  path: "/how-it-works",
})

export default async function HowItWorksPage() {
  const rates = await getPublicRates()

  const steps: { title: string; body: React.ReactNode }[] = [
    {
      title: "Submit your care request",
      body: (
        <>
          <p>Fill in the booking form about the person who needs care. We ask about:</p>
          <ul className="mt-3 flex list-disc flex-col gap-1 pl-5">
            <li>The type of care needed, and the person&apos;s age and general support needs</li>
            <li>Where care is needed, the preferred start date, and the days and hours</li>
            <li>Any mobility, communication or personal care needs</li>
            <li>Anything else that helps us understand the request</li>
          </ul>
          {rates && (
            <p className="mt-3">
              Everyday care can start {rates.minLeadTimeHours} hours after you ask. Care our team reviews first needs {rates.reviewLeadTimeHours}{" "}
              hours, so we have time to talk to you and match properly. You can book up to {rates.maxAdvanceDays} days ahead.
            </p>
          )}
        </>
      ),
    },
    {
      title: "Choose your caregiver",
      body: "You see caregivers our team has checked and approved for that care, who cover your area and are free for every visit, with their experience, languages and ratings. Choose the one you would like.",
    },
    {
      title: "Sensitive care is reviewed first",
      body: "For personal care, dementia care, mother and baby support, special-needs care and care packages, our team reviews your request first. Where it helps, we contact you with questions or arrange a conversation before sending you caregivers to choose from.",
    },
    {
      title: "Payment and confirmation",
      body: "You pay by card or bank transfer through Paystack, and your caregiver confirms the booking in the app. If they cannot take it, we offer it to the next caregiver on your list. If nobody on your list can, our team finds another suitable caregiver or refunds you in full.",
    },
    {
      title: "Care begins",
      body: "The caregiver starts the agreed assignment, checking in and out so the time and place are recorded. You can contact us through the help chat with any question, feedback or concern.",
    },
    {
      title: "Feedback and follow-up",
      body: rates
        ? `We encourage you to share feedback. You have ${rates.reviewWindowHours} hours after each visit to confirm it or tell us about a problem, and our team reviews any concern and takes the right steps.`
        : "We encourage you to share feedback. Where a concern comes up, our team reviews it and takes the right steps.",
    },
  ]

  return (
    <>
      <PageIntro title="How to arrange care with Loving Keepers">
        <p>We want finding care to be as straightforward as possible. Here is what happens when you make a request.</p>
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
                <div className="mt-3 max-w-[60ch] text-lg text-muted-foreground">{typeof s.body === "string" ? <p>{s.body}</p> : s.body}</div>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-12 max-w-[60ch] text-lg">
          Looking for a long-term, live-in or relocation arrangement? That follows its own process.{" "}
          <Link href="/custom-placement" className="font-bold underline underline-offset-4">
            How custom placement works
          </Link>
          .
        </p>
        <div className="mt-6 flex flex-wrap gap-x-8">
          <MoreLink href="/services">Our services</MoreLink>
          <MoreLink href="/pricing">Pricing</MoreLink>
        </div>
      </Section>

      <Section id="from-abroad" className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Booking care from abroad</H2>
          <div className="flex flex-col gap-5 text-lg">
            <p>
              Wherever you live, you can arrange care for a parent in Nigeria from your phone.
            </p>
            <CheckList
              items={[
                "Add your relative's home address and a local emergency contact",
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
          <H2>Family Care Circle</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              Living in another city or country shouldn&apos;t stop you being involved in the care of someone you love.
              Booking coordination, ordinary communication and basic follow-up are already part of our service, at no
              extra charge.
            </p>
            <p>
              You can add the people who should know how care is going. They see the visit record for the person you name,
              with check-in and check-out times. They can&apos;t pay or change bookings unless you give them that right.
            </p>
            <p>
              Family Care Circle is for families, especially outside Nigeria, who want extra, structured communication.
              Depending on the arrangement agreed, it may include:
            </p>
            <CheckList
              items={[
                "Scheduled written care updates",
                "Structured phone or video check-ins with an authorised family contact",
                "Monthly summaries of the care arrangement",
                "Coordination of several care arrangements",
              ]}
            />
            <p className="text-muted-foreground">
              Updates go only to the family contacts agreed in the arrangement, and we respect the privacy of the person
              receiving care. Family Care Circle is not medical monitoring and does not guarantee anyone&apos;s health or
              wellbeing.
            </p>
            <div>
              <MoreLink href="/contact?reason=care_circle">Enquire about Family Care Circle</MoreLink>
            </div>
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
                Our team is alerted straight away and offers you a replacement or a full refund.
              </p>
            </div>
            <div>
              <h3 className="text-2xl">You&apos;re not happy with a visit</h3>
              <p className="mt-3">
                Tell us within the review time. {disputeSentence(rates)}
              </p>
            </div>
            <div>
              <h3 className="text-2xl">There is an emergency</h3>
              <p className="mt-3">
                The caregiver or you can press the emergency button in the app, which alerts our team and your emergency
                contact. In a medical emergency, call {rates?.emergencyNumber ?? "112"} first.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Tell us who needs care"
        body="Send a care request and our team will review it and contact you about the next steps."
        label="Submit a care request"
      />
    </>
  )
}
