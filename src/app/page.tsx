import type { Metadata } from "next"
import Link from "next/link"
import { Check } from "lucide-react"
import { HeldUnderline, Mark } from "@/components/brand/mark"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader, primaryButton, secondaryButton } from "@/components/site/site-header"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF } from "@/components/site/links"
import { CareFinder, type FinderTab } from "@/components/site/care-finder"
import { getPublicRates, percent, type PublicRates } from "@/lib/public/rates"
import { applyBps, formatNaira } from "@/lib/money"

// Rebuilt in the background at most every 10 minutes, so rate card changes in admin reach the site.
export const revalidate = 600

export const metadata: Metadata = {
  title: "Loving Keepers: trusted caregivers for your family",
  description:
    "Book vetted, independent caregivers in Lagos for children, older parents and loved ones with extra needs, by the hour, shift, week or month. A coordinator confirms every match.",
  alternates: { canonical: "/" },
}

// Services grouped by who the care is for, which is how families choose.
const GROUPS: { title: string; codes: string[] }[] = [
  { title: "For older parents and relatives", codes: ["companionship", "appointment_accompaniment"] },
  { title: "For children and new mothers", codes: ["childcare", "postpartum", "special_needs_companion"] },
  { title: "Around the home", codes: ["domestic_help"] },
]

const EXAMPLE_SERVICE = "childcare"

function Section({ id, className = "", children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-4 ${className}`}>
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">{children}</div>
    </section>
  )
}

export default async function Home() {
  const rates = await getPublicRates()
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 font-bold focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero rates={rates} />
        <HowItWorks />
        <Services rates={rates} />
        <Safety />
        <FromAbroad rates={rates} />
        <ForCaregivers rates={rates} />
        <Questions rates={rates} />
        <FinalCall />
      </main>
      <SiteFooter />
    </>
  )
}

// Who the care is for → the services that fit, in order of how often families need them.
const FINDER: { key: string; label: string; intro: string; codes: string[] }[] = [
  {
    key: "older",
    label: "An older parent",
    intro: "Company, help at home and someone to go with them to appointments.",
    codes: ["companionship", "appointment_accompaniment", "domestic_help"],
  },
  {
    key: "child",
    label: "A child",
    intro: "Care at home for babies and children, including school runs.",
    codes: ["childcare", "special_needs_companion"],
  },
  {
    key: "mother",
    label: "A new mother",
    intro: "Rest, meals, baby care and help around the house after the birth.",
    codes: ["postpartum", "childcare", "domestic_help"],
  },
  {
    key: "extra",
    label: "Someone with extra needs",
    intro: "A trained companion who follows their Special Needs Support Passport.",
    codes: ["special_needs_companion", "companionship", "appointment_accompaniment"],
  },
]

function finderTabs(rates: PublicRates): FinderTab[] {
  const byCode = new Map(rates.services.map((s) => [s.code, s]))
  return FINDER.map((t) => ({
    key: t.key,
    label: t.label,
    intro: t.intro,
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

function Hero({ rates }: { rates: PublicRates | null }) {
  const tabs = rates ? finderTabs(rates) : []
  return (
    <section className="bg-mist">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-12 pb-14 sm:pt-16 sm:pb-20 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <div>
          <h1 className="text-[2.75rem] leading-[1.05] sm:text-6xl lg:text-7xl">
            Trusted caregivers for <HeldUnderline>your family</HeldUnderline>
          </h1>
          <p className="mt-6 max-w-[48ch] text-xl">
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

        {rates && tabs.length > 0 && (
          <CareFinder
            tabs={tabs}
            bookHref={BOOK_CARE_HREF}
            feeNote={`Totals include the ${percent(rates.familyFeeBps.local)} payment and protection fee (${percent(rates.familyFeeBps.international)} for cards issued outside Nigeria).`}
          />
        )}
      </div>
    </section>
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
      body: "We shortlist checked caregivers who are approved for that service, live nearby and are free on your days. We ring them to confirm, then send you their profiles to choose from.",
    },
    {
      title: "Pay, then follow every visit",
      body: "Pay by card or bank transfer through Paystack. The caregiver checks in and out in the app, so you and anyone you add can see each visit. You confirm the visit went well, or tell us about a problem, before the caregiver is paid.",
    },
  ]
  return (
    <Section id="how-it-works">
      <h2 className="text-3xl sm:text-4xl lg:text-5xl">How booking works</h2>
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
    </Section>
  )
}

function Services({ rates }: { rates: PublicRates | null }) {
  return (
    <Section id="services" className="bg-surface">
      <h2 className="text-3xl sm:text-4xl lg:text-5xl">Care by the hour</h2>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {rates
          ? `Every booking is at least ${rates.minHours} hours and starts at least ${rates.minLeadTimeHours} hours from when you book. `
          : ""}
        Our caregivers give everyday care and company. They are not nurses, and we don&apos;t offer nursing care.
      </p>

      {!rates ? (
        <p className="mt-8 rounded-xl bg-mist p-6">
          Prices could not be loaded just now. Refresh the page, or create an account to see them when you book.
        </p>
      ) : (
        <>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {GROUPS.map((g) => {
              const items = rates.services.filter((s) => g.codes.includes(s.code))
              if (!items.length) return null
              return (
                <div key={g.title} className="rounded-xl bg-bg p-6">
                  <h3 className="text-xl">{g.title}</h3>
                  <ul className="mt-4 flex flex-col gap-6">
                    {items.map((s) => (
                      <li key={s.code}>
                        <p className="flex flex-col">
                          <span className="font-bold">{s.name}</span>
                          <span className="font-heading text-lg font-extrabold tabular-nums">
                            {formatNaira(s.hourlyRateKobo)}
                            <span className="font-sans text-base font-normal text-muted-foreground"> an hour</span>
                          </span>
                        </p>
                        <p className="mt-1 text-muted-foreground">{s.description}</p>
                        {s.needsReview && (
                          <p className="mt-1 text-base text-muted-foreground">
                            A coordinator talks with you before matching.
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>

          {/* Any service added in admin that isn't in a group above still shows. */}
          {rates.services.some((s) => !GROUPS.some((g) => g.codes.includes(s.code))) && (
            <ul className="mt-6 flex flex-col gap-4 rounded-xl bg-bg p-6">
              {rates.services
                .filter((s) => !GROUPS.some((g) => g.codes.includes(s.code)))
                .map((s) => (
                  <li key={s.code}>
                    <span className="font-bold">{s.name}</span>: {formatNaira(s.hourlyRateKobo)} an hour.{" "}
                    <span className="text-muted-foreground">{s.description}</span>
                  </li>
                ))}
            </ul>
          )}

          <div className="mt-14 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl">Shifts, weeks and months</h2>
              <p className="mt-3 max-w-[48ch] text-muted-foreground">
                For regular care, a package costs less than paying by the hour. Overnight and live-in care are agreed
                with a coordinator first.
                {rates.specialNeedsUpliftBps > 0 &&
                  ` Monthly packages for special-needs care cost ${percent(rates.specialNeedsUpliftBps)} more.`}
              </p>
            </div>
            <table className="w-full text-left">
              <caption className="sr-only">Package prices</caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-3 pr-4 font-bold">
                    Package
                  </th>
                  <th scope="col" className="py-3 text-right font-bold">
                    Price
                  </th>
                </tr>
              </thead>
              <tbody>
                {rates.packages.map((p) => (
                  <tr key={p.code} className="border-b border-border">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      {p.name}
                    </th>
                    <td className="py-3 text-right font-bold tabular-nums">{formatNaira(p.priceKobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-10 max-w-[65ch]">
            On top of the service price, you pay a payment and protection fee of {percent(rates.familyFeeBps.local)}, or{" "}
            {percent(rates.familyFeeBps.international)} for cards issued outside Nigeria. Transport to and from
            appointments is charged at cost.
            {rates.areas.length > 0 && ` ${startingIn(rates.areas)}`}
          </p>
        </>
      )}
    </Section>
  )
}

function Safety() {
  const checks = [
    "Their ID document is checked and their identity verified",
    "Their home address is checked",
    "Two references are called",
    "They pass an interview and a practical assessment",
    "Each service they offer is approved on its own",
  ]
  const everyBooking = [
    "A coordinator confirms every match",
    "Families confirm their ID before their first booking",
    "Caregivers check in and out with the time and place recorded",
    "An emergency button alerts our coordinator and your emergency contact",
  ]
  return (
    <section id="safety" className="scroll-mt-4 bg-accent text-white [&_:focus-visible]:outline-white">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <Mark tone="white" className="size-14" />
          <h2 className="mt-6 text-3xl sm:text-5xl lg:text-6xl">Every caregiver is checked before their first booking.</h2>
          <ul className="mt-8 flex flex-col gap-3 text-lg">
            {checks.map((c) => (
              <li key={c} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0" />
                {c}
              </li>
            ))}
          </ul>
        </div>
        <div className="self-end rounded-xl bg-accent-hover p-6 sm:p-8">
          <h3 className="text-2xl">On every booking</h3>
          <ul className="mt-5 flex flex-col gap-3">
            {everyBooking.map((c) => (
              <li key={c} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0" />
                {c}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function FromAbroad({ rates }: { rates: PublicRates | null }) {
  return (
    <Section>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <h2 className="text-3xl sm:text-4xl lg:text-5xl">Booking for a parent in Lagos from abroad</h2>
        <div className="flex flex-col gap-4 text-lg">
          <p>
            You can book and pay from anywhere. Add the address in Lagos and a local emergency contact, and add
            brothers, sisters or a neighbour as contacts who can see visit updates too.
          </p>
          <p className="text-muted-foreground">
            We record your relative&apos;s agreement to care, or your authority to arrange it for them.
            {rates &&
              ` For bookings from abroad and for special-needs care there is a one-time care assessment fee of ${formatNaira(rates.careAssessmentFeeKobo)}, taken off your first booking.`}
          </p>
        </div>
      </div>
    </Section>
  )
}

function ForCaregivers({ rates }: { rates: PublicRates | null }) {
  const example = rates?.services.find((s) => s.code === EXAMPLE_SERVICE) ?? rates?.services[0]
  const hours = example && rates ? Math.max(example.minHours, rates.minHours) : 0
  const amount = example ? example.hourlyRateKobo * hours : 0
  const keepShort = rates ? 10000 - rates.commissionBps.hourly : 0
  const keepMonthly = rates ? 10000 - rates.commissionBps.monthly : 0

  return (
    <Section id="for-caregivers" className="bg-surface">
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl">Work as a Loving Keepers caregiver</h2>
          <p className="mt-4 max-w-[52ch] text-lg">
            Choose the services you offer, the areas you travel to and the hours you are free. We find the families,
            handle payment and support you on every booking.
          </p>
          {rates && example && (
            <p className="mt-4 max-w-[52ch] text-lg">
              You keep {percent(keepShort)} of the service price on hourly, shift and weekly bookings, and{" "}
              {percent(keepMonthly)} on monthly ones. For {hours} hours of {example.name.toLowerCase().split(" /")[0]}{" "}
              at {formatNaira(example.hourlyRateKobo)} an hour, you are paid{" "}
              <strong>{formatNaira(amount - applyBps(amount, rates.commissionBps.hourly))}</strong>, straight to your
              bank account after the visit.
            </p>
          )}
          <Link href={BECOME_CAREGIVER_HREF} className={`${secondaryButton} mt-8`}>
            Apply to be a caregiver
          </Link>
        </div>
        <div className="rounded-xl bg-mist p-6 sm:p-8">
          <h3 className="text-2xl">What you need to apply</h3>
          <ul className="mt-5 flex flex-col gap-3">
            {[
              "You are 18 or older",
              "A government ID",
              "Two people who can give you a reference",
              "A smartphone, to check in and out of visits",
            ].map((c) => (
              <li key={c} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
                {c}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-muted-foreground">
            The application saves as you go, so you can stop and finish it later.
          </p>
        </div>
      </div>
    </Section>
  )
}

function Questions({ rates }: { rates: PublicRates | null }) {
  const cancellation = rates?.familyCancellation ?? []
  const qa: { q: string; a: React.ReactNode }[] = [
    {
      q: "Are the caregivers employed by Loving Keepers?",
      a: "No. They are independent providers who have passed our checks and agreed to our standards. We find them for you, confirm each match, handle payment and support both sides on every booking.",
    },
    {
      q: "What if the caregiver can't come?",
      a: "Our coordinator is alerted straight away and offers you a replacement caregiver or a full refund.",
    },
    ...(cancellation.length
      ? [
          {
            q: "What if I need to cancel?",
            a: (
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {cancellation.map((r, i) => {
                  const prev = cancellation[i - 1]
                  const when =
                    i === 0
                      ? `${r.min_hours_before} hours or more before the start`
                      : r.min_hours_before === 0
                        ? `Less than ${prev.min_hours_before} hours before`
                        : `${r.min_hours_before} to ${prev.min_hours_before} hours before`
                  return (
                    <li key={r.min_hours_before}>
                      {when}:{" "}
                      {r.caregiver_share_bps === 0
                        ? "full refund of the service price"
                        : `${percent(r.caregiver_share_bps)} of the service price goes to the caregiver for keeping the time free, and the rest is refunded`}
                      .
                    </li>
                  )
                })}
              </ul>
            ),
          },
        ]
      : []),
    {
      q: "How do I pay?",
      a: "By card or bank transfer through Paystack, after you have chosen your caregiver. You see the service price, the fee and the total before you pay.",
    },
    {
      q: "Do you offer nursing or medical care?",
      a: "No. Our caregivers give everyday care, company and help at home. For nursing or medical care, please speak to a licensed provider.",
    },
  ]
  return (
    <Section id="questions">
      <h2 className="text-3xl sm:text-4xl lg:text-5xl">Questions families ask</h2>
      <div className="mt-8 flex max-w-3xl flex-col gap-3">
        {qa.map(({ q, a }) => (
          <details key={q} className="group rounded-md bg-surface">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md px-5 py-4 font-bold hover:bg-mist [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden className="text-2xl leading-none transition-transform duration-150 group-open:rotate-45">
                +
              </span>
            </summary>
            <div className="px-5 pb-5 text-muted-foreground">{a}</div>
          </details>
        ))}
      </div>
    </Section>
  )
}

function FinalCall() {
  return (
    <Section className="bg-mist">
      <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl">Tell us who needs care</h2>
          <p className="mt-2 max-w-[50ch] text-lg">
            Create an account, add who the care is for and choose your days. A coordinator takes it from there.
          </p>
        </div>
        <Link href={BOOK_CARE_HREF} className={primaryButton}>
          Book care
        </Link>
      </div>
    </Section>
  )
}

// Area names often contain "and" themselves, so they are listed after a colon.
function startingIn(areas: string[]): string {
  if (areas.length === 1) return `We are starting in ${areas[0]}.`
  const count = ["two", "three", "four", "five"][areas.length - 2] ?? String(areas.length)
  return `We are starting in ${count} parts of Lagos: ${areas.join(", ")}.`
}
