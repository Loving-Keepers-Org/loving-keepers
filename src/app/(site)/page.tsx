import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { AbroadIcon, CheckedIcon } from "@/components/brand/care-icons"
import {
  CallToAction,
  CheckList,
  H2,
  MoreLink,
  PricesUnavailable,
  QuestionList,
  Section,
  ServiceGroups,
  feeSentence,
} from "@/components/site/blocks"
import { CareQuiz, type QuizAudience, type QuizRates } from "@/components/site/care-quiz"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF } from "@/components/site/links"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { faqGroups } from "@/content/faq"
import { applyBps, formatNaira } from "@/lib/money"
import { getPublicRates, lowestByKind, percent, type PublicRates } from "@/lib/public/rates"
import { PACKAGE_KINDS, PACKAGE_KIND_LABEL, PACKAGE_PER } from "@/lib/packages"
// Stock photos (Pexels licence), used to illustrate. See src/assets/photos/CREDITS.md.
import heroPhoto from "@/assets/photos/hero-baby-play.jpg"
import caregiverPortrait from "@/assets/photos/caregiver-portrait.jpg"
import childPhoto from "@/assets/photos/child.jpg"
import extraNeeds from "@/assets/photos/extra-needs.jpg"
import { COMPANY } from "@/content/company"
import newMother from "@/assets/photos/new-mother.jpg"
import olderParents from "@/assets/photos/older-parents.jpg"
import olderWoman from "@/assets/photos/older-woman.jpg"

// Rebuilt in the background at most every 10 minutes, so rate card changes in admin reach the site.
export const revalidate = 600

export const metadata: Metadata = {
  title: "Loving Keepers: trusted caregivers for your family",
  description:
    "Book vetted, independent caregivers in Nigeria for children, older parents and loved ones with extra needs, by the day, week or month. A coordinator confirms every match.",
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
    slogan: "Trusted caregivers for your family",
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
      {rates && <Finder rates={rates} />}
      <HowItWorks />
      <Services rates={rates} />
      <Safety />
      <FromAbroad />
      <ForCaregivers rates={rates} />
      <Questions rates={rates} />
      <CallToAction
        title="Tell us who needs care"
        body="Create an account, add who the care is for and choose your days. A coordinator takes it from there."
      />
    </>
  )
}

// "Find the right care" quiz: one entry per audience, with the service we suggest first.
const AUDIENCES: QuizAudience[] = [
  {
    key: "older",
    label: "An older parent",
    intro: "Company, help at home and someone to go with them to appointments.",
    photo: olderParents,
    photoAlt: "Two older women in head wraps, smiling together at home",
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
    photoAlt: "A baby in a purple head wrap laughing while an adult plays with her on the floor",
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
    photoAlt: "A smiling mother in a blue head wrap holding her newborn",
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
    photoAlt: "A young woman and a girl smiling at each other while they put things away at home",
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
          return [p.code, { name: p.name, kind, priceKobo: p.priceKobo, specialNeedsUplift: p.specialNeedsUplift }]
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
  // the bottom on phones) keeps the white text readable; the child stays clear on the right.
  return (
    <section className="relative isolate overflow-hidden bg-foreground text-white [&_:focus-visible]:outline-white">
      <div className="absolute inset-x-0 top-0 -z-20 h-[62%] lg:inset-y-0 lg:left-[15%] lg:h-auto">
        <Image
          src={heroPhoto}
          alt="A baby in a purple head wrap laughing while a woman plays with her on the floor"
          priority
          placeholder="blur"
          fill
          sizes="(min-width: 1024px) 85vw, 100vw"
          className="object-cover object-[62%_35%] lg:object-[50%_45%]"
        />
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-foreground from-40% via-foreground/60 via-55% to-foreground/0 to-70% lg:bg-linear-to-r lg:from-foreground lg:from-15% lg:via-foreground/60 lg:via-40% lg:to-foreground/0 lg:to-60%"
      />
      <div className="mx-auto flex min-h-[760px] max-w-6xl items-end px-5 pt-72 pb-12 sm:min-h-[820px] sm:pb-16 lg:min-h-[min(100svh,900px)] lg:items-center lg:pt-32 lg:pb-24">
        <div className="max-w-lg">
          <h1 className="text-[2.75rem] leading-[1.05] text-white sm:text-6xl lg:text-7xl">
            Trusted caregivers for your family
          </h1>
          <p className="mt-6 max-w-[46ch] text-xl text-white">
            Book vetted caregivers in Nigeria for children, older parents and loved ones with extra needs.
            Choose care by the day, week or month. A coordinator confirms every match.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={BOOK_CARE_HREF} className={primaryButton}>
              Book care
            </Link>
            <Link
              href={BECOME_CAREGIVER_HREF}
              className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border-2 border-white px-5 font-bold text-white transition-[background-color,transform] duration-150 hover:bg-white/15 active:translate-y-px"
            >
              Become a caregiver
            </Link>
          </div>
          <p className="mt-6 text-white/85">Coming soon...</p>
        </div>
      </div>
    </section>
  )
}

function Finder({ rates }: { rates: PublicRates }) {
  const audiences = AUDIENCES.filter((a) => rates.services.some((s) => s.code === a.serviceCode))
  if (audiences.length === 0) return null
  return <CareQuiz id="find-care" audiences={audiences} rates={quizRates(rates)} bookHref={BOOK_CARE_HREF} />
}

function HowItWorks() {
  const steps = [
    {
      title: "Tell us who needs care, and when",
      body: "Choose the service, the area and the days. You see the full price before you pay anything.",
    },
    {
      title: "A coordinator sends you 1 to 3 caregivers",
      body: "We shortlist checked caregivers who are approved for that service, live nearby and are free on your days, ring them to confirm, and send you their profiles.",
    },
    {
      title: "Pay, then follow every visit",
      body: "Pay through Paystack. The caregiver checks in and out in the app, so you and anyone you add can see each visit.",
    },
  ]
  return (
    <Section id="how-it-works" className="bg-surface">
      <H2>How booking works</H2>
      <ol className="mt-10 grid gap-10 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3">
            <span aria-hidden className="font-heading text-5xl font-extrabold text-muted-foreground">
              {i + 1}
            </span>
            <h3 className="text-xl">
              <span className="sr-only">Step {i + 1}: </span>
              {s.title}
            </h3>
            <p className="max-w-[40ch] text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8">
        <MoreLink href="/how-it-works">More about how booking works</MoreLink>
      </div>
    </Section>
  )
}

function Services({ rates }: { rates: PublicRates | null }) {
  return (
    <Section id="services" className="bg-bg">
      <H2>Care for every stage of family life</H2>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Our caregivers give everyday care and company. They are not nurses, and we don&apos;t offer nursing care.
      </p>
      <div className="mt-10">{rates ? <ServiceGroups rates={rates} linkToDetail /> : <PricesUnavailable />}</div>
      {rates && <PlanPrices rates={rates} />}
      {rates && (
        <p className="mt-8 max-w-[65ch]">
          {feeSentence(rates)}
        </p>
      )}
      <div className="mt-6">
        <MoreLink href="/services">Prices, fees and the price estimator</MoreLink>
      </div>
    </Section>
  )
}

/** "Daily from ₦18,000", "Weekly from ₦55,000", "Monthly from ₦200,000", for any service. */
function PlanPrices({ rates }: { rates: PublicRates }) {
  const low = lowestByKind(rates)
  const plans = PACKAGE_KINDS.flatMap((k) => (low[k] ? [{ kind: k, pkg: low[k] }] : []))
  if (!plans.length) return null
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-3">
      {plans.map(({ kind, pkg }) => (
        <li key={kind} className="rounded-xl bg-surface p-5 ring-1 ring-line">
          <p className="font-bold">{PACKAGE_KIND_LABEL[kind]}</p>
          <p className="mt-1 font-heading text-2xl font-extrabold tabular-nums">
            <span className="font-sans text-base font-normal text-muted-foreground">from </span>
            {formatNaira(pkg.priceKobo)}
            <span className="font-sans text-base font-normal text-muted-foreground"> {PACKAGE_PER[kind]}</span>
          </p>
          <p className="mt-1 text-base text-muted-foreground">{pkg.name}</p>
        </li>
      ))}
    </ul>
  )
}

function Safety() {
  return (
    <section id="safety" className="scroll-mt-4 bg-foreground text-white [&_:focus-visible]:outline-white">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <span className="inline-flex size-14 items-center justify-center rounded-md bg-white/10">
            <CheckedIcon className="size-8" />
          </span>
          <h2 className="mt-6 text-3xl sm:text-5xl lg:text-6xl">Every caregiver is checked before their first booking.</h2>
          <CheckList
            tone="inherit"
            className="mt-8 text-lg"
            items={[
              "Their ID document is checked and their identity verified",
              "Their home address is checked",
              "Two references are called",
              "They pass an interview and a practical assessment",
              "Each service they offer is approved on its own",
            ]}
          />
          <Link href="/safety" className="mt-8 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            How we keep care safe
          </Link>
        </div>
        <div className="self-end rounded-[20px] bg-white/10 p-6 sm:p-8">
          <h3 className="text-2xl">On every booking</h3>
          <CheckList
            tone="inherit"
            className="mt-5"
            items={[
              "A coordinator confirms every match",
              "Families confirm their ID before their first booking",
              "Caregivers check in and out with the time and place recorded",
              "An emergency button alerts our coordinator and your emergency contact",
            ]}
          />
        </div>
      </div>
    </section>
  )
}

function FromAbroad() {
  return (
    <Section className="bg-bg">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <Image
          src={olderWoman}
          alt="An older woman in a head wrap, smiling, in black and white"
          placeholder="blur"
          sizes="(min-width: 1024px) 480px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_30%] lg:aspect-[4/5]"
        />
        <div>
          <span className="inline-flex size-12 items-center justify-center rounded-md bg-surface">
            <AbroadIcon className="size-7" />
          </span>
          <H2 className="mt-5">Book care for a parent from abroad</H2>
          <div className="mt-5 flex flex-col gap-4 text-lg">
            <p>
              You can book and pay from anywhere. Enter your parent’s address in Nigeria and a local emergency contact.
              You can also invite siblings or a neighbour to see visit updates.
            </p>
            <p>A coordinator rings each caregiver before you see their profile, and you choose who comes.</p>
            <div>
              <MoreLink href="/how-it-works#from-abroad">How booking from abroad works</MoreLink>
            </div>
          </div>
        </div>
      </div>
    </Section>
  )
}


function ForCaregivers({ rates }: { rates: PublicRates | null }) {
  // Pay example: a full day of care, the most common first booking.
  const example = rates ? lowestByKind(rates).shift : undefined

  return (
    <Section id="for-caregivers" className="bg-surface">
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <H2>Work as a Loving Keepers caregiver</H2>
          <p className="mt-4 max-w-[52ch] text-lg">
            Choose the services you offer, the areas you travel to and the hours you are free. We find the families,
            handle payment and support you on every booking.
          </p>
          {rates && example && (
            <p className="mt-4 max-w-[52ch] text-lg">
              You keep most of the price of every booking: {percent(10000 - rates.commissionBps.shift)} on daily and weekly
              care, and {percent(10000 - rates.commissionBps.monthly)} on monthly care. For a{" "}
              {example.name.toLowerCase().replace(/\s*\(.*\)$/, "")} at {formatNaira(example.priceKobo)}, you are paid{" "}
              <strong>{formatNaira(example.priceKobo - applyBps(example.priceKobo, example.commissionBps))}</strong>.
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={BECOME_CAREGIVER_HREF} className={secondaryButton}>
              Join the caregiver waitlist
            </Link>
            <MoreLink href="/for-caregivers">Pay, requirements and how it works</MoreLink>
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <Image
            src={caregiverPortrait}
            alt="A smiling woman in a patterned head wrap and dress"
            placeholder="blur"
            sizes="(min-width: 1024px) 520px, 100vw"
            className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_20%]"
          />
          <div className="rounded-[20px] bg-bg p-6 sm:p-8">
          <h3 className="text-2xl">What you need to apply</h3>
          <CheckList
            className="mt-5"
            items={[
              "You are 18 or older",
              "A government ID",
              "Two people who can give you a reference",
              "A smartphone, to check in and out of visits",
            ]}
          />
          <p className="mt-5 text-muted-foreground">
            The application saves as you go, so you can stop and finish it later.
          </p>
          </div>
        </div>
      </div>
    </Section>
  )
}

function Questions({ rates }: { rates: PublicRates | null }) {
  const all = faqGroups(rates).flatMap((g) => g.items)
  const pick = ["Are the caregivers employed by Loving Keepers?", "What if the caregiver can't come?", "What if I need to cancel?", "How do I pay?", "Do you offer nursing or medical care?"]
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
