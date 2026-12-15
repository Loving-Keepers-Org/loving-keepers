import type { Metadata } from "next"
import { Mark } from "@/components/brand/mark"
import { CallToAction, CheckList, H2, PageIntro, Section } from "@/components/site/blocks"
import { getPublicRates } from "@/lib/public/rates"

export const revalidate = 600

export const metadata: Metadata = {
  title: "Safety: how we check caregivers | Loving Keepers",
  description:
    "Every Loving Keepers caregiver passes ID, address and reference checks, an interview and a practical assessment before their first booking. How we verify families, record visits and handle emergencies.",
  alternates: { canonical: "/safety" },
}

const VETTING = [
  {
    title: "Application",
    body: "They tell us about their experience, the age groups they care for and the services they want to offer, and upload their documents. They agree to background checks.",
  },
  {
    title: "Identity",
    body: "We check their government ID document and verify their identity through a verification provider.",
  },
  {
    title: "Address",
    body: "We check where they live, which is also how we match them to nearby families.",
  },
  {
    title: "References",
    body: "We call two people who know their work, such as a former employer or a family they cared for.",
  },
  {
    title: "Interview and practical assessment",
    body: "A coordinator meets them, and they show how they would handle real care situations.",
  },
  {
    title: "Approval, one service at a time",
    body: "Each service they offer is approved separately. A caregiver approved for childcare is not offered postpartum or special-needs bookings unless approved for those too.",
  },
]

export default async function SafetyPage() {
  const rates = await getPublicRates()
  return (
    <>
      <PageIntro title="How we keep care safe">
        <p>
          You are letting someone into your home to care for a person you love. Here is what we do before, during and
          after every booking.
        </p>
      </PageIntro>

      <section id="vetting" className="scroll-mt-4 bg-foreground text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <Mark tone="white" className="size-14" />
          <h2 className="mt-6 max-w-[22ch] text-3xl sm:text-5xl lg:text-6xl">
            Every caregiver is checked before their first booking.
          </h2>
          <ol className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {VETTING.map((v, i) => (
              <li key={v.title}>
                <h3 className="text-xl">
                  <span className="mr-2 font-heading" aria-hidden>
                    {i + 1}.
                  </span>
                  <span className="sr-only">Stage {i + 1}: </span>
                  {v.title}
                </h3>
                <p className="mt-2 text-lg">{v.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-[60ch] text-lg">
            Caregivers&apos; documents and check results are kept in private storage that only our coordinators can
            open, through links that expire after a few minutes.
          </p>
        </div>
      </section>

      <Section id="matching">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <H2>A person confirms every match</H2>
            <p className="mt-4 max-w-[52ch] text-lg">
              Our app suggests caregivers who are approved for the service, nearby and free. A coordinator then rings
              them, checks they are right for your family and confirms before you see their profiles.
            </p>
            <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">
              Postpartum, special-needs, overnight and live-in care always get a conversation with a coordinator first.
            </p>
          </div>
          <div>
            <H2>Families are checked too</H2>
            <p className="mt-4 max-w-[52ch] text-lg">
              Caregivers need to feel safe as well. Families confirm their ID before their first booking, and every
              booking has a named account holder and an emergency contact.
            </p>
          </div>
        </div>
      </Section>

      <Section id="during-visits" className="bg-surface">
        <H2>During every visit</H2>
        <div className="mt-10 grid gap-10 lg:grid-cols-3">
          <div>
            <h3 className="text-2xl">Check-in and check-out</h3>
            <p className="mt-3 text-lg text-muted-foreground">
              The caregiver checks in and out in the app with the time and place recorded. You and the contacts you add
              can see each visit.
            </p>
          </div>
          <div>
            <h3 className="text-2xl">An emergency button</h3>
            <p className="mt-3 text-lg text-muted-foreground">
              It alerts our coordinator and your emergency contact at once, and opens an incident record. In a medical
              emergency, call 112 first.
            </p>
          </div>
          <div>
            <h3 className="text-2xl">Problems are looked into</h3>
            <p className="mt-3 text-lg text-muted-foreground">
              {rates
                ? `You have ${rates.reviewWindowHours} hours after each visit to tell us about a problem. `
                : "Tell us about a problem after any visit. "}
              The caregiver&apos;s pay for that part is held while a coordinator looks into it and records a decision.
            </p>
          </div>
        </div>
      </Section>

      <Section id="privacy">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Your family&apos;s information</H2>
          <CheckList
            className="text-lg"
            items={[
              "The caregiver sees the exact address and care notes only once a booking is confirmed and paid",
              "The Special Needs Support Passport is shared only with the caregiver assigned to that booking",
              "Contacts you add see only the people you choose",
              "Our coordinators use two-step sign-in, and every change they make is recorded",
              "Card payments are handled by Paystack. We never see or store your card number",
            ]}
          />
        </div>
      </Section>

      <Section id="limits" className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>What our caregivers don&apos;t do</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              Our caregivers give everyday care, company and help at home. They are not nurses, and they don&apos;t give
              injections, dress wounds or carry out other nursing tasks.
            </p>
            <p className="text-muted-foreground">
              If your relative needs nursing or medical care, please arrange it with a licensed provider. Our caregiver
              can work alongside them.
            </p>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Book care you can check"
        body="See who is coming, what it costs and every visit record, from your phone."
        secondary={{ href: "/how-it-works", label: "How booking works" }}
      />
    </>
  )
}
