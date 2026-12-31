import Image from "next/image"
import Link from "next/link"
import team from "@/assets/photos/caregiver-team.jpg"
import { CallToAction, CheckList, H2, PageIntro, QuestionList, Section } from "@/components/site/blocks"
import { BECOME_CAREGIVER_HREF, CAREGIVER_LOGIN_HREF } from "@/components/site/links"
import { primaryButton } from "@/components/site/site-header"
import { caregiverQuestions } from "@/content/faq"
import { getPublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"
import { payoutWindow } from "@/lib/payout-timing"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Join our caregiver network",
  description:
    "Trained caregivers in Nigeria: join the Loving Keepers caregiver network for elderly care, personal care, childcare, mother and baby, special needs, daily living and hospital companionship.",
  path: "/for-caregivers",
})

const APPLY_STEPS = [
  { title: "Submit your application", body: "Tell us about yourself, your experience, your training and where you would like to work." },
  {
    title: "Submit supporting documents",
    body: "Valid ID, a caregiver certificate, a current Basic Life Support (BLS) certificate, two references, and any other training or qualifications relevant to the role. A police character certificate is optional, but caregivers who provide one have a higher chance of being hired.",
  },
  { title: "Verification and assessment", body: "We review your application and documents, check certificates and qualifications as appropriate, and may ask for more information." },
  { title: "Discussion and suitability review", body: "Suitable applicants may be invited to talk about their experience, availability, preferred assignments and the care they can give." },
  {
    title: "Approval and matching",
    body: "If you meet our requirements, you join the network and are considered for suitable assignments. Joining doesn't guarantee immediate or continuous bookings.",
  },
]

const AREAS = [
  "Elderly care",
  "Personal care assistance",
  "Childcare and nanny services",
  "Mother and baby support",
  "Special-needs support",
  "General care and daily living assistance",
  "Hospital companionship",
  "Relevant healthcare support roles (engaged for non-clinical duties only)",
]

const LOOK_FOR = [
  "Relevant caregiving experience",
  "A caregiver certificate and a current Basic Life Support (BLS) certificate",
  "Appropriate training for the services you want to provide",
  "Good communication and interpersonal skills",
  "Patience and compassion",
  "Reliability and professionalism",
  "Respect for clients' privacy and dignity",
  "Willingness to follow agreed care instructions",
  "Understanding of personal responsibility and safeguarding",
]

export default async function ForCaregiversPage() {
  const rates = await getPublicRates()

  return (
    <>
      <PageIntro
        title="Join the Loving Keepers caregiver network"
        aside={
          <Image
            src={team}
            alt="A female and a male caregiver in sage-green uniforms, smiling"
            placeholder="blur"
            priority
            sizes="(min-width: 1024px) 480px, 100vw"
            className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_20%]"
          />
        }
      >
        <p>
          Are you a trained caregiver with the right attitude, experience and commitment to quality care? We welcome people
          who take caregiving seriously and understand the responsibility of supporting children, older people and anyone
          who needs extra help.
        </p>
        <p className="text-muted-foreground">
          Our caregivers give non-clinical care only. We also welcome caregivers open to long-term, live-in or relocation
          placements and hospital companionship.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={BECOME_CAREGIVER_HREF} className={primaryButton}>
            Apply to become a caregiver
          </Link>
          <p>
            Already a Loving Keepers caregiver?{" "}
            <Link href={CAREGIVER_LOGIN_HREF} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
              Log in
            </Link>
          </p>
        </div>
      </PageIntro>

      <Section id="who-can-apply">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <H2>Who can apply?</H2>
            <p className="mt-4 max-w-[52ch] text-lg">We welcome applications from people with relevant experience or training in:</p>
            <CheckList className="mt-5 text-lg" items={AREAS} />
            <p className="mt-5 max-w-[52ch] text-muted-foreground">You must be able to provide the documents and information we need for screening.</p>
          </div>
          <div>
            <H2>What we look for</H2>
            <CheckList className="mt-6 text-lg" items={LOOK_FOR} />
          </div>
        </div>
      </Section>

      <Section id="process" className="bg-surface">
        <H2>Our application and screening process</H2>
        <ol className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-5 lg:gap-6">
          {APPLY_STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2">
              <span aria-hidden className="font-heading text-4xl leading-none font-extrabold text-muted-foreground">
                {i + 1}
              </span>
              <h3 className="text-xl">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h3>
              <p className="text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="pay">
        <H2>How you are paid</H2>
        <p className="mt-4 max-w-[60ch] text-lg">
          Every offer shows what you will be paid for that booking, so you decide with the amount in front of you. You
          are paid to your own bank account
          {rates ? ` ${payoutWindow(rates.payoutDelayHours)}` : " shortly"} after you check out, as long as the family hasn&apos;t
          reported a problem. Weekly and monthly bookings work the same way, after your last visit of the week or month.
        </p>
        <p className="mt-4 max-w-[65ch] text-muted-foreground">
          The family pays a separate fee on top, which doesn&apos;t come out of your pay.
        </p>
      </Section>

      <Section id="how-it-works" className="bg-surface">
        <H2>How you work with us</H2>
        <CheckList
          className="mt-6 max-w-[70ch] text-lg"
          items={[
            "You are an independent provider, not an employee",
            "You choose your services, the areas you travel to and when you are free",
            "Before accepting an offer you see the area, duties, hours, your pay, cancellation terms and our team's contact",
            "You cover your own journey to and from the place of work; travel during the care is agreed in advance",
            "You check in and out of each visit in the app",
            "Our team is there to help on every booking, and the emergency button alerts us at once",
          ]}
        />
      </Section>

      <Section id="questions">
        <H2>Questions caregivers ask</H2>
        <div className="mt-8">
          <QuestionList items={caregiverQuestions(rates)} />
        </div>
      </Section>

      <CallToAction
        title="Be one of our first caregivers"
        body="Join the waitlist and we'll invite you to apply when we open in your area. It takes two minutes."
        href={BECOME_CAREGIVER_HREF}
        label="Apply to become a caregiver"
      />
    </>
  )
}
