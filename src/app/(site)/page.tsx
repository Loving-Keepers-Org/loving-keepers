import type { Metadata } from "next"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { AbroadIcon, CheckedIcon } from "@/components/brand/care-icons"
import { HeldUnderline } from "@/components/brand/mark"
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
  startingIn,
} from "@/components/site/blocks"
import { CareFinder, type FinderTab } from "@/components/site/care-finder"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF } from "@/components/site/links"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { EXAMPLE_SERVICE } from "@/content/services"
import { faqGroups } from "@/content/faq"
import { applyBps, formatNaira } from "@/lib/money"
import { getPublicRates, percent, type PublicRates } from "@/lib/public/rates"
// Stock photos (Pexels licence), used to illustrate. See src/assets/photos/CREDITS.md.
import careAtHome from "@/assets/photos/care-at-home.jpg"
import caregiverPortrait from "@/assets/photos/caregiver-portrait.jpg"
import childPhoto from "@/assets/photos/child.jpg"
import extraNeeds from "@/assets/photos/extra-needs.jpg"
import { COMPANY } from "@/content/company"
import newMother from "@/assets/photos/new-mother.jpg"
import olderParents from "@/assets/photos/older-parents.jpg"
import parentInLagos from "@/assets/photos/parent-in-lagos.jpg"

// Rebuilt in the background at most every 10 minutes, so rate card changes in admin reach the site.
export const revalidate = 600

export const metadata: Metadata = {
  title: "Loving Keepers: trusted caregivers for your family",
  description:
    "Book vetted, independent caregivers in Lagos for children, older parents and loved ones with extra needs, by the hour, shift, week or month. A coordinator confirms every match.",
  alternates: { canonical: "/" },
}

/** Tells search engines who we are. Only facts: no ratings or review counts. */
function OrganizationData({ areas }: { areas: string[] }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Loving Keepers",
    url: site,
    logo: `${site}/brand/mark-1024.png`,
    slogan: "Trusted caregivers for your family",
    areaServed: areas.length ? areas.map((a) => ({ "@type": "Place", name: `${a}, Lagos` })) : { "@type": "City", name: "Lagos" },
    ...(COMPANY.email ? { email: COMPANY.email } : {}),
    ...(COMPANY.phone ? { telephone: COMPANY.phone } : {}),
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
}

export default async function Home() {
  const rates = await getPublicRates()
  return (
    <>
      <OrganizationData areas={rates?.areas ?? []} />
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

const FINDER: { key: string; label: string; intro: string; codes: string[]; photo: StaticImageData; photoAlt: string }[] = [
  {
    key: "older",
    label: "An older parent",
    intro: "Company, help at home and someone to go with them to appointments.",
    codes: ["companionship", "appointment_accompaniment", "domestic_help"],
    photo: olderParents,
    photoAlt: "Two older women in head wraps, smiling together at home",
  },
  {
    key: "child",
    label: "A child",
    intro: "Care at home for babies and children, including school runs.",
    codes: ["childcare", "special_needs_companion"],
    photo: childPhoto,
    photoAlt: "A baby in a purple head wrap laughing while an adult plays with her on the floor",
  },
  {
    key: "mother",
    label: "A new mother",
    intro: "Rest, meals, baby care and help around the house after the birth.",
    codes: ["postpartum", "childcare", "domestic_help"],
    photo: newMother,
    photoAlt: "A smiling mother in a blue head wrap holding her newborn",
  },
  {
    key: "extra",
    label: "Someone with extra needs",
    intro: "A trained companion who follows their Special Needs Support Passport.",
    codes: ["special_needs_companion", "companionship", "appointment_accompaniment"],
    photo: extraNeeds,
    photoAlt: "A young woman and a girl smiling at each other while they put things away at home",
  },
]

function finderTabs(rates: PublicRates): FinderTab[] {
  const byCode = new Map(rates.services.map((s) => [s.code, s]))
  return FINDER.map((t) => ({
    key: t.key,
    label: t.label,
    intro: t.intro,
    photo: t.photo,
    photoAlt: t.photoAlt,
    services: t.codes.flatMap((code) => {
      const s = byCode.get(code)
      if (!s) return []
      const hours = Math.max(s.minHours, rates.minHours)
      const amount = s.hourlyRateKobo * hours
      return [
        {
          code,
          name: s.name,
          hourly: formatNaira(s.hourlyRateKobo),
          hours,
          total: formatNaira(amount + applyBps(amount, rates.familyFeeBps.local)),
        },
      ]
    }),
  })).filter((t) => t.services.length > 0)
}

function Hero() {
  return (
    <section className="bg-surface">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-14 sm:pt-14 sm:pb-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <h1 className="text-[2.75rem] leading-[1.05] sm:text-6xl lg:text-7xl">
            Trusted caregivers for <HeldUnderline>your family</HeldUnderline>
          </h1>
          <p className="mt-6 max-w-[46ch] text-xl">
            Vetted carers for children, older parents and loved ones with extra needs, booked by the hour or the month
            in Lagos. A coordinator confirms every match.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={BOOK_CARE_HREF} className={primaryButton}>
              Book care
            </Link>
            <Link href={BECOME_CAREGIVER_HREF} className={secondaryButton}>
              Become a caregiver
            </Link>
          </div>
          <p className="mt-6 text-muted-foreground">Opening in Lagos on 30 December 2026.</p>
        </div>
        <Image
          src={careAtHome}
          alt="A young woman sitting on the floor at home, playing with a small child"
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 520px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover object-top lg:aspect-[4/5]"
        />
      </div>
    </section>
  )
}

function Finder({ rates }: { rates: PublicRates }) {
  const tabs = finderTabs(rates)
  if (tabs.length === 0) return null
  return (
    <Section id="who-needs-care" className="bg-bg">
      <CareFinder
        tabs={tabs}
        bookHref={BOOK_CARE_HREF}
        feeNote={`Totals include the ${percent(rates.familyFeeBps.local)} payment and protection fee (${percent(rates.familyFeeBps.international)} for cards issued outside Nigeria).`}
      />
    </Section>
  )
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
      <H2>Care by the hour</H2>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Our caregivers give everyday care and company. They are not nurses, and we don&apos;t offer nursing care.
      </p>
      <div className="mt-10">{rates ? <ServiceGroups rates={rates} linkToDetail /> : <PricesUnavailable />}</div>
      {rates && (
        <p className="mt-8 max-w-[65ch]">
          {feeSentence(rates)} {startingIn(rates.areas)}
        </p>
      )}
      <div className="mt-6">
        <MoreLink href="/services">Packages, fees and the price estimator</MoreLink>
      </div>
    </Section>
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
          src={parentInLagos}
          alt="An older woman in a head wrap, smiling, in black and white"
          placeholder="blur"
          sizes="(min-width: 1024px) 480px, 100vw"
          className="aspect-[4/3] w-full rounded-[20px] object-cover object-[50%_30%] lg:aspect-[4/5]"
        />
        <div>
          <span className="inline-flex size-12 items-center justify-center rounded-md bg-surface">
            <AbroadIcon className="size-7" />
          </span>
          <H2 className="mt-5">Booking for a parent in Lagos from abroad</H2>
          <div className="mt-5 flex flex-col gap-4 text-lg">
            <p>
              You can book and pay from anywhere. Add the address in Lagos and a local emergency contact, and add
              brothers, sisters or a neighbour as contacts who can see visit updates too.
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
  const example = rates?.services.find((s) => s.code === EXAMPLE_SERVICE) ?? rates?.services[0]
  const hours = example && rates ? Math.max(example.minHours, rates.minHours) : 0
  const amount = example ? example.hourlyRateKobo * hours : 0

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
              You keep {percent(10000 - rates.commissionBps.hourly)} of the service price on hourly, shift and weekly
              bookings, and {percent(10000 - rates.commissionBps.monthly)} on monthly ones. For {hours} hours of{" "}
              {example.name.toLowerCase().split(" /")[0]} at {formatNaira(example.hourlyRateKobo)} an hour, you are paid{" "}
              <strong>{formatNaira(amount - applyBps(amount, rates.commissionBps.hourly))}</strong>.
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={BECOME_CAREGIVER_HREF} className={secondaryButton}>
              Apply to be a caregiver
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
