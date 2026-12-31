import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { ClipboardList, CreditCard, HeartHandshake, Search, Users } from "lucide-react"
import { AbroadIcon, CheckedIcon } from "@/components/brand/care-icons"
import { CallToAction, CheckList, H2, MoreLink, NonClinicalNotice, PricesUnavailable, QuestionList, Section, feeSentence } from "@/components/site/blocks"
import { CareQuiz, type QuizAudience, type QuizRates } from "@/components/site/care-quiz"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF, CUSTOM_PLACEMENT_HREF, HOSPITAL_SUPPORT_HREF } from "@/components/site/links"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { faqGroups } from "@/content/faq"
import { HOSPITAL_SERVICE, SERVICE_DETAIL } from "@/content/services"
import { formatNaira } from "@/lib/money"
import { getPublicRates, type PublicRates } from "@/lib/public/rates"
import { servicePhoto } from "@/lib/site/service-photos"
// Illustrative photos (AI-generated, not our caregivers or clients). See src/assets/photos/CREDITS.md.
import heroPhoto from "@/assets/photos/family-care.jpg"
import caregiverTeam from "@/assets/photos/caregiver-team.jpg"
import childPhoto from "@/assets/photos/childcare.jpg"
import extraNeeds from "@/assets/photos/special-needs.jpg"
import { COMPANY } from "@/content/company"
import newMother from "@/assets/photos/mother-and-baby.jpg"
import olderParents from "@/assets/photos/elderly-companionship.jpg"
import careCoordination from "@/assets/photos/care-coordination.jpg"
import hospitalPhoto from "@/assets/photos/hospital-accompaniment.jpg"

// Rebuilt in the background at most every 10 minutes, so rate card changes in admin reach the site.
export const revalidate = 600

export const metadata: Metadata = {
  title: "Loving Keepers: care you can trust, people who truly care",
  description:
    "Loving Keepers sources, screens and matches caregivers in Nigeria for elderly care, personal care, childcare, mother and baby support, special-needs support, everyday help and hospital companionship.",
  alternates: { canonical: "/" },
}

/** Tells search engines who we are. Only facts: no ratings or review counts. */
function OrganizationData() {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Loving Keepers",
    url: site,
    logo: `${site}/brand/mark-1024.png`,
    slogan: "Care you can trust. People who truly care.",
    areaServed: { "@type": "Country", name: "Nigeria" },
    ...(COMPANY.email ? { email: COMPANY.email } : {}),
    ...(COMPANY.phone ? { telephone: COMPANY.phone } : {}),
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
}

export default async function Home() {
  const rates = await getPublicRates()
  return (
    <>
      <OrganizationData />
      <Hero />
      <Hospital rates={rates} />
      <Services rates={rates} />
      {rates && <Finder rates={rates} />}
      <WhyUs />
      <CustomPlacement />
      <HowItWorks />
      <FamiliesAnywhere />
      <ForCaregivers />
      <Questions rates={rates} />
      <CallToAction
        title="Let's find the right care for someone you love"
        body="Tell us what kind of support you need, and our team will help you understand the next steps."
        label="Find a caregiver"
      />
      <Section className="bg-bg">
        <NonClinicalNotice />
      </Section>
    </>
  )
}

/** The lowest daily price for a service, or the lowest price of any plan if it has no daily one. */
function fromLine(rates: PublicRates, code: string) {
  const plans = rates.packages.filter((p) => p.serviceCode === code || p.serviceCode === null)
  const daily = plans.filter((p) => p.kind === "shift")
  const pool = daily.length ? daily : plans
  if (!pool.length) return null
  const low = pool.reduce((a, b) => (b.priceKobo < a.priceKobo ? b : a))
  return `From ${formatNaira(low.priceKobo)} ${low.kind === "monthly" ? "a month" : low.kind === "weekly" ? "a week" : "a day"}`
}

// "Find the right care" quiz: one entry per audience, with the service we suggest first.
const AUDIENCES: QuizAudience[] = [
  {
    key: "older",
    label: "An older parent",
    intro: "Company, help at home and someone to go with them to appointments.",
    photo: olderParents,
    photoFocus: "45% 35%",
    photoAlt: "A caregiver sharing tea and conversation with an older woman at home",
    tint: "marigold",
    serviceCode: "companionship",
    alsoCodes: ["appointment_accompaniment", "domestic_help"],
    specialNeeds: false,
  },
  {
    key: "child",
    label: "A child",
    intro: "Care at home for babies and children, including school runs.",
    photo: childPhoto,
    photoFocus: "50% 40%",
    photoAlt: "A caregiver reading a picture book with two young children at home",
    tint: "lilac",
    serviceCode: "childcare",
    alsoCodes: ["special_needs_companion"],
    specialNeeds: false,
  },
  {
    key: "mother",
    label: "A new mother",
    intro: "Rest, meals, baby care and help around the house after the birth.",
    photo: newMother,
    photoFocus: "72% 40%",
    photoAlt: "A caregiver holding a newborn while the mother rests on the sofa",
    tint: "sky",
    serviceCode: "postpartum",
    alsoCodes: ["childcare", "domestic_help"],
    specialNeeds: false,
  },
  {
    key: "extra",
    label: "Someone with extra needs",
    intro: "A trained companion who follows their Special Needs Support Passport.",
    photo: extraNeeds,
    photoFocus: "62% 45%",
    photoAlt: "A companion doing a jigsaw puzzle with a girl who uses a wheelchair",
    tint: "coral",
    serviceCode: "special_needs_companion",
    alsoCodes: ["companionship", "appointment_accompaniment"],
    specialNeeds: true,
  },
]

function quizRates(rates: PublicRates): QuizRates {
  return {
    services: Object.fromEntries(
      rates.services.map((s) => [s.code, { name: s.name, hourlyKobo: s.hourlyRateKobo, minHours: s.minHours, transportAtCost: s.transportAtCost }]),
    ),
    packages: Object.fromEntries(
      rates.packages
        .filter((p) => p.kind === "shift" || p.kind === "weekly" || p.kind === "monthly")
        .map((p) => {
          const kind = p.kind as "shift" | "weekly" | "monthly"
          return [p.code, { name: p.name, kind, serviceCode: p.serviceCode, priceKobo: p.priceKobo, specialNeedsUplift: p.specialNeedsUplift }]
        }),
    ),
    feeBps: rates.familyFeeBps,
    specialNeedsUpliftBps: rates.specialNeedsUpliftBps,
    careAssessmentFeeKobo: rates.careAssessmentFeeKobo,
    minHours: rates.minHours,
  }
}

function Hero() {
  // The photo fills the whole first screen. A charcoal shade (from the left on large screens, from
  // the bottom on phones) keeps the white text readable; the people stay clear on the right.
  return (
    <section className="relative isolate overflow-hidden bg-foreground text-white [&_:focus-visible]:outline-white">
      <div className="absolute inset-x-0 top-0 -z-20 h-[62%] lg:inset-y-0 lg:left-[26%] lg:h-auto">
        <Image
          src={heroPhoto}
          alt="A caregiver sitting with an older woman at home, showing her something on a phone"
          priority
          placeholder="blur"
          fill
          sizes="(min-width: 1024px) 85vw, 100vw"
          className="object-cover object-[45%_35%] lg:object-[40%_40%]"
        />
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-foreground from-40% via-foreground/60 via-55% to-foreground/0 to-70% lg:bg-linear-to-r lg:from-foreground lg:from-26% lg:via-foreground/50 lg:via-38% lg:to-foreground/0 lg:to-50%"
      />
      <div className="mx-auto flex min-h-[760px] max-w-6xl items-end px-5 pt-72 pb-12 sm:min-h-[820px] sm:pb-16 lg:min-h-[min(calc(100svh-4rem),900px)] lg:items-center lg:pt-16 lg:pb-24">
        <div className="max-w-lg">
          <h1 className="text-[2.75rem] leading-[1.05] text-white sm:text-6xl lg:text-7xl">Care you can trust. People who truly care.</h1>
          <p className="mt-6 max-w-[46ch] text-xl text-white">
            Finding the right person to care for someone you love should not be difficult. We source, screen and match
            caregivers, and we take verification seriously, so you can feel more confident about who comes into your home.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={BOOK_CARE_HREF} className={primaryButton}>
              Find a caregiver
            </Link>
            <Link
              href="/services"
              className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border-2 border-white px-5 font-bold text-white transition-[background-color,transform] duration-150 hover:bg-white/15 active:translate-y-px"
            >
              Explore our services
            </Link>
          </div>
          <p className="mt-6 text-white/85">Coming soon...</p>
        </div>
      </div>
    </section>
  )
}

function Hospital({ rates }: { rates: PublicRates | null }) {
  const from = rates ? fromLine(rates, HOSPITAL_SERVICE) : null
  return (
    <Section id="hospital-support" className="bg-surface">
      <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <p className="font-bold text-text-muted">Hospital accompaniment and bedside companionship</p>
          <H2 className="mt-3">You can&apos;t always be there. We can help you be there in another way.</H2>
          <p className="mt-5 max-w-[56ch] text-lg">
            Work, distance and other responsibilities can make it hard to go with a loved one to hospital appointments,
            or stay with them in hospital. We can arrange a suitable caregiver for non-clinical company and practical help.
          </p>
          <CheckList
            className="mt-6 text-lg"
            items={[
              "Hospital and appointment accompaniment",
              "Company during hospital visits",
              "Bedside companionship on day and night shifts",
              "Agreed updates to authorised family contacts",
              "Practical help within the caregiver's competence and hospital rules",
            ]}
          />
          <p className="mt-6 max-w-[56ch] text-muted-foreground">
            Round-the-clock cover needs two caregivers working separate 12-hour shifts.
            {from && ` ${from}.`}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={HOSPITAL_SUPPORT_HREF} className={primaryButton}>
              Request hospital support
            </Link>
            <MoreLink href={`/services#${HOSPITAL_SERVICE}`}>Learn more</MoreLink>
          </div>
        </div>
        <Image
          src={hospitalPhoto}
          alt="A caregiver walking beside an older man with a walking stick, outside a clinic"
          placeholder="blur"
          sizes="(min-width: 1024px) 520px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover lg:aspect-[4/5]"
        />
      </div>
    </Section>
  )
}

function Services({ rates }: { rates: PublicRates | null }) {
  return (
    <Section id="services" className="bg-bg">
      <H2>Support for every stage of life</H2>
      <p className="mt-4 max-w-[62ch] text-lg text-muted-foreground">
        Every family has different care needs. Whether you need regular help at home, support for an older parent, help
        with your child or someone with the right experience for a loved one with additional needs, we can help you find
        suitable care.
      </p>
      {rates ? (
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rates.services.map((s) => {
            const from = fromLine(rates, s.code)
            return (
              <li key={s.code} className="flex flex-col overflow-hidden rounded-[20px] bg-surface ring-1 ring-line">
                <Image src={servicePhoto(s.code)} alt="" placeholder="blur" sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="aspect-[3/2] w-full object-cover" />
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-xl">
                    <Link href={`/services#${s.code}`} className="underline-offset-4 hover:underline">
                      {s.name}
                    </Link>
                  </h3>
                  <p className="mt-2 flex-1 text-muted-foreground">{SERVICE_DETAIL[s.code]?.summary ?? s.description}</p>
                  {from && <p className="mt-4 font-bold">{from}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="mt-10">
          <PricesUnavailable />
        </div>
      )}
      {rates && <p className="mt-8 max-w-[65ch] text-muted-foreground">{feeSentence(rates)}</p>}
      <div className="mt-6 flex flex-wrap gap-x-8">
        <MoreLink href="/services">View all services</MoreLink>
        <MoreLink href="/pricing">See every price</MoreLink>
      </div>
    </Section>
  )
}

function Finder({ rates }: { rates: PublicRates }) {
  const audiences = AUDIENCES.filter((a) => rates.services.some((s) => s.code === a.serviceCode))
  if (audiences.length === 0) return null
  return <CareQuiz id="find-care" audiences={audiences} rates={quizRates(rates)} bookHref={BOOK_CARE_HREF} />
}

function WhyUs() {
  const points = [
    { title: "Caregiver verification", body: "We check each caregiver's identity and ask for relevant supporting documents before we consider them for a placement." },
    {
      title: "Training and certificate checks",
      body: "We review relevant training certificates and, where possible, take steps to verify them with the institution or organisation that issued them.",
    },
    { title: "Experience and suitability", body: "We consider previous experience, references, practical skills and suitability for the particular assignment." },
    { title: "Careful matching", body: "We look at the needs of the person receiving care before recommending a caregiver." },
    { title: "Ongoing communication", body: "We encourage families and our team to keep talking, so concerns and feedback are dealt with." },
    { title: "Booking coordination and follow-up", body: "We manage the booking, communication and follow-up, so you always have a clear point of contact." },
  ]
  return (
    <section id="why-us" className="scroll-mt-4 bg-foreground text-white [&_:focus-visible]:outline-white">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <span className="inline-flex size-14 items-center justify-center rounded-md bg-white/10">
          <CheckedIcon className="size-8" />
        </span>
        <h2 className="mt-6 max-w-[20ch] text-3xl sm:text-5xl lg:text-6xl">We take caregiving seriously</h2>
        <p className="mt-5 max-w-[60ch] text-lg text-white/85">
          Inviting someone into your home to care for a loved one takes trust. That is why we don&apos;t simply assign the
          first available person: we screen, verify training and match caregivers to each family&apos;s needs.
        </p>
        <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {points.map((p) => (
            <li key={p.title}>
              <h3 className="text-xl text-white">{p.title}</h3>
              <p className="mt-2 text-white/80">{p.body}</p>
            </li>
          ))}
        </ul>
        <Link href="/safety" className="mt-10 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Learn about our standards
        </Link>
      </div>
    </section>
  )
}

function CustomPlacement() {
  return (
    <Section id="custom-placement" className="bg-surface">
      <div className="grid gap-8 rounded-[20px] bg-mist p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div>
          <H2>Need a dedicated caregiver for your home or family?</H2>
          <p className="mt-4 max-w-[58ch] text-lg">
            For long-term, live-in, direct employment or relocation arrangements, we source, screen and shortlist suitable
            candidates and help coordinate the placement.
          </p>
        </div>
        <div className="flex flex-col items-start gap-4">
          <p className="text-lg">
            <span className="font-heading text-3xl font-extrabold">From ₦150,000</span>
            <span className="block text-muted-foreground">
              A one-time recruitment and placement fee. The caregiver&apos;s salary and any relocation or transport costs are separate.
            </span>
          </p>
          <Link href={CUSTOM_PLACEMENT_HREF} className={primaryButton}>
            Request a custom placement
          </Link>
        </div>
      </div>
    </Section>
  )
}

function HowItWorks() {
  const steps = [
    { icon: ClipboardList, title: "Tell us what you need", body: "Send a short request about the person who needs care, the support they need and your preferred schedule." },
    { icon: Search, title: "We review your request", body: "Our team looks at the level of support needed and the kind of caregiver who would suit." },
    { icon: Users, title: "We match you with a caregiver", body: "We find a suitable caregiver based on the care needed, availability, experience and relevant training." },
    { icon: CreditCard, title: "Confirm your booking", body: "Once the details are agreed, you confirm the booking and pay securely online." },
    { icon: HeartHandshake, title: "Care begins", body: "The caregiver gives the agreed support, and our team stays available for any questions or concerns." },
  ]
  return (
    <Section id="how-it-works" className="bg-bg">
      <div className="max-w-2xl">
        <H2>Getting the right care is simple</H2>
        <p className="mt-4 text-lg text-muted-foreground">Five steps from your first message to care at home. You pay only once the details are agreed.</p>
      </div>
      <ol className="relative mt-12 grid gap-6 lg:grid-cols-5 lg:gap-5">
        {/* The line joining the steps: down the left on phones, across the top on wide screens. */}
        <span aria-hidden className="absolute top-6 bottom-6 left-6 w-0.5 bg-line lg:top-6 lg:right-[10%] lg:bottom-auto lg:left-[10%] lg:h-0.5 lg:w-auto" />
        {steps.map((s, i) => {
          const Icon = s.icon
          return (
            <li key={s.title} className="relative flex gap-5 lg:flex-col lg:items-center lg:gap-4 lg:text-center">
              <span
                aria-hidden
                className="relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-xl font-extrabold text-primary-foreground ring-8 ring-bg"
              >
                {i + 1}
              </span>
              <div className="flex flex-1 flex-col gap-2 rounded-2xl bg-surface p-5 ring-1 ring-line lg:w-full">
                <Icon aria-hidden className="size-6 text-accent lg:mx-auto" />
                <h3 className="text-lg leading-snug">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="text-base text-muted-foreground">{s.body}</p>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3">
        <Link href={BOOK_CARE_HREF} className={primaryButton}>
          Book care now
        </Link>
        <MoreLink href="/how-it-works">More about how it works</MoreLink>
      </div>
    </Section>
  )
}

function FamiliesAnywhere() {
  return (
    <Section className="bg-surface">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <Image
          src={careCoordination}
          alt="A member of the Loving Keepers team on the phone with a family, at a desk with a laptop"
          placeholder="blur"
          sizes="(min-width: 1024px) 480px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_30%] lg:aspect-[4/5]"
        />
        <div>
          <span className="inline-flex size-12 items-center justify-center rounded-md bg-mist">
            <AbroadIcon className="size-7" />
          </span>
          <H2 className="mt-5">Supporting families, wherever they are</H2>
          <div className="mt-5 flex flex-col gap-4 text-lg">
            <p>You do not have to be close by to stay involved in a loved one&apos;s care.</p>
            <p>
              If you live in another city or outside Nigeria, we make it easier to arrange support for your loved one here.
              Booking coordination and ordinary communication are part of our service.
            </p>
            <p>
              Family Care Circle is for families who want extra, structured updates about their loved one&apos;s care.
            </p>
            <div>
              <MoreLink href="/how-it-works#care-circle">Learn about Family Care Circle</MoreLink>
            </div>
          </div>
        </div>
      </div>
    </Section>
  )
}

function ForCaregivers() {
  return (
    <Section id="for-caregivers" className="bg-bg">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <H2>Join the Loving Keepers caregiver network</H2>
          <p className="mt-4 max-w-[52ch] text-lg">
            Are you a trained caregiver with the right attitude, experience and commitment to quality care? We welcome
            caregivers who are patient, dependable and professional, and who work within their training and experience.
          </p>
          <p className="mt-4 max-w-[52ch] text-lg">You see your pay for each booking before you accept it.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={BECOME_CAREGIVER_HREF} className={secondaryButton}>
              Join our caregiver network
            </Link>
            <MoreLink href="/for-caregivers">Who can apply and how</MoreLink>
          </div>
        </div>
        <Image
          src={caregiverTeam}
          alt="A female and a male caregiver in sage-green uniforms, smiling"
          placeholder="blur"
          sizes="(min-width: 1024px) 520px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_20%]"
        />
      </div>
    </Section>
  )
}

function Questions({ rates }: { rates: PublicRates | null }) {
  const all = faqGroups(rates).flatMap((g) => g.items)
  const pick = [
    "Are your caregivers verified?",
    "Are your caregivers nurses or doctors?",
    "Can I book a caregiver for one day?",
    "Are transport costs included?",
    "Do you provide 24-hour hospital companionship?",
    "What if I need to cancel?",
  ]
  const items = pick.map((q) => all.find((i) => i.q === q)).filter((i) => !!i)
  return (
    <Section id="questions" className="bg-surface">
      <H2>Questions families ask</H2>
      <div className="mt-8">
        <QuestionList items={items} />
      </div>
      <div className="mt-6">
        <MoreLink href="/faq">All questions</MoreLink>
      </div>
    </Section>
  )
}
