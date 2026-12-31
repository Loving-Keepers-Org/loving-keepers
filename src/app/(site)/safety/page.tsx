import { Mark } from "@/components/brand/mark"
import { CallToAction, CheckList, H2, NonClinicalNotice, PageIntro, Section } from "@/components/site/blocks"
import { disputeSentence, getPublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Safety and trust",
  description:
    "How Loving Keepers screens caregivers: identity checks, training and certificate verification, experience and references, role suitability, conduct expectations and ongoing feedback.",
  path: "/safety",
})

const VETTING = [
  { title: "Identity verification", body: "We ask for and review identification documents to confirm the caregiver's identity." },
  {
    title: "Training and certificate verification",
    body: "We ask for relevant training certificates and qualifications. Where possible, we confirm them with the institution or training organisation. An uploaded certificate alone is not proof that it is genuine.",
  },
  { title: "Experience review", body: "We ask about previous caregiving roles, responsibilities, experience and the kinds of people they have supported." },
  { title: "References", body: "Where applicable, we ask for and check professional or previous work references." },
  {
    title: "Role suitability",
    body: "We assess whether their experience and training suit the type of care requested. Someone suitable for companionship may not be suitable for personal care or a special-needs assignment.",
  },
  { title: "Conduct and professional expectations", body: "Caregivers are expected to show professionalism, respect, patience, confidentiality and responsibility." },
  { title: "Ongoing feedback", body: "We encourage families to report concerns and share feedback, so service quality can be monitored." },
  { title: "Booking coordination and follow-up", body: "We manage the booking, keep in touch with families and follow up on the service." },
]

export default async function SafetyPage() {
  const rates = await getPublicRates()
  return (
    <>
      <PageIntro title="Trust begins with the right checks">
        <p>Choosing someone to care for a loved one is a major decision, and screening caregivers is a central part of our service.</p>
        <p className="text-muted-foreground">
          Willingness to care isn&apos;t enough. Relevant knowledge, training, experience, conduct and suitability matter.
        </p>
      </PageIntro>

      <section id="vetting" className="scroll-mt-4 bg-foreground text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <Mark tone="white" className="size-14" />
          <h2 className="mt-6 max-w-[22ch] text-3xl sm:text-5xl lg:text-6xl">Our caregiver screening process</h2>
          <p className="mt-5 max-w-[60ch] text-lg text-white/85">
            Our difference is the work behind each match: sourcing, identity checks, certificate review, experience and
            reference checks, a suitability assessment, coordination and follow-up.
          </p>
          <ol className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
            {VETTING.map((v, i) => (
              <li key={v.title}>
                <h3 className="text-xl">
                  <span className="mr-2 font-heading" aria-hidden>
                    {i + 1}.
                  </span>
                  <span className="sr-only">Step {i + 1}: </span>
                  {v.title}
                </h3>
                <p className="mt-2 text-white/85">{v.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-[60ch] text-lg">
            Caregivers&apos; documents and check results are kept in private storage that only our team can open,
            through links that expire after a few minutes.
          </p>
        </div>
      </section>

      <Section id="matching">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <H2>How caregivers are matched</H2>
            <p className="mt-4 max-w-[52ch] text-lg">
              You only see caregivers our team has checked and approved for the care you need, who work with your relative&apos;s
              age group, cover your area and are free for every visit.
            </p>
            <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">
              Personal care, dementia care, mother and baby support, special-needs care and care packages always get a conversation with
              our team before you see any caregiver.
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
              It alerts our team and your emergency contact at once, and opens an incident record. In a medical
              emergency, call {rates?.emergencyNumber ?? "112"} first.
            </p>
          </div>
          <div>
            <h3 className="text-2xl">Problems are looked into</h3>
            <p className="mt-3 text-lg text-muted-foreground">
              {rates
                ? `You have ${rates.reviewWindowHours} hours after each visit to tell us about a problem. `
                : "Tell us about a problem after any visit. "}
              {disputeSentence(rates)}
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
              "Our team uses two-step sign-in, and every change we make is recorded",
              "Card payments are handled by Paystack. We never see or store your card number",
            ]}
          />
        </div>
      </Section>

      <Section id="limits" className="bg-surface">
        <H2>A non-clinical service</H2>
        <NonClinicalNotice className="mt-8 bg-bg" />
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="text-2xl">Please don&apos;t ask caregivers to</h3>
            <CheckList
              className="mt-4 text-lg"
              items={[
                "Carry out medical procedures",
                "Give injections or medical treatment",
                "Give medical advice or diagnoses",
                "Dress wounds or carry out other clinical duties",
                "Carry out clinical monitoring",
                "Provide physiotherapy, occupational therapy, speech therapy, ABA or other specialist therapy",
                "Do anything outside their verified training and competence",
              ]}
            />
          </div>
          <div>
            <h3 className="text-2xl">Our commitment to families</h3>
            <CheckList
              className="mt-4 text-lg"
              items={[
                "Take caregiver screening seriously",
                "Match caregivers to the care that is needed",
                "Communicate clearly about the service",
                "Encourage respectful treatment of every client",
                "Deal with service concerns through a proper process",
              ]}
            />
            <p className="mt-6 text-muted-foreground">
              Verification reduces risk but cannot guarantee that no incident will happen. Please give us accurate
              information about the person&apos;s needs and any relevant risks, so we can make the right matching decisions.
              We will never describe a caregiver as a nurse, therapist or other regulated professional unless the
              qualification and registration have been checked where applicable.
            </p>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Find care with confidence"
        body="Tell us what support you need, and we will match a screened, suitable caregiver."
        label="Find a caregiver"
        secondary={{ href: "/how-it-works", label: "How booking works" }}
      />
    </>
  )
}
