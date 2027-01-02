import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CallToAction, QuestionList } from "@/components/site/blocks"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { BookingSteps, LgaChips, placeData, ServiceCards } from "@/components/seo/place-blocks"
import { commonQuestions } from "@/content/seo"
import { formatNaira } from "@/lib/money"
import { getPublicRates, lowestByKind } from "@/lib/public/rates"
import { findOpenState, getOpenStates, stateLabel } from "@/lib/seo/areas"
import { faqData, JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

type Params = Promise<{ state: string; lga: string }>

export async function generateStaticParams() {
  return (await getOpenStates()).flatMap((s) => s.lgas.map((l) => ({ state: s.slug, lga: l.slug })))
}

async function load(p: Awaited<Params>) {
  const state = await findOpenState(p.state)
  const lga = state?.lgas.find((l) => l.slug === p.lga)
  return state && lga ? { state, lga } : null
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await load(await params)
  if (!found) return {}
  const { state, lga } = found
  return pageMetadata({
    title: `Home care in ${lga.name}, ${stateLabel(state.state)}`,
    description: `Screened caregivers in ${lga.name}, ${stateLabel(state.state)}: elderly care, childcare, mother and baby support, hospital support and daily living help at home. Book online.`,
    path: `/care-in/${state.slug}/${lga.slug}`,
  })
}

export default async function LgaPage({ params }: { params: Params }) {
  const [found, rates] = await Promise.all([load(await params), getPublicRates()])
  if (!found) notFound()
  const { state, lga } = found
  const where = stateLabel(state.state)
  const place = `${lga.name}, ${where}`
  const low = rates ? lowestByKind(rates) : null
  const book = `/book?area=${lga.id}`
  const questions = commonQuestions(rates, [
    {
      q: `Do you have caregivers in ${lga.name}?`,
      a: `Yes. ${lga.name} is open for bookings, which means caregivers there have passed our checks. When you book, you see the caregivers who are free at your times.`,
    },
  ])
  const path = `/care-in/${state.slug}/${lga.slug}`
  const data = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Home care in ${place}`,
    url: `${SITE_URL}${path}`,
    about: { "@type": "Service", serviceType: "Home care", provider: ORGANIZATION_REF, areaServed: placeData(lga.name, where) },
  }
  const faq = faqData(questions)
  const nearby = state.lgas.filter((l) => l.id !== lga.id)

  return (
    <>
      <JsonLd data={faq ? [data, faq] : data} />
      <section className="bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs
            items={[
              { name: "Where we provide care", path: "/care-in" },
              { name: where, path: `/care-in/${state.slug}` },
              { name: lga.name, path },
            ]}
          />
          <p className="mt-6 inline-flex rounded-full bg-surface px-3 py-1 font-bold text-primary ring-1 ring-line">Open for bookings</p>
          <h1 className="mt-4 text-4xl sm:text-5xl">Home care in {lga.name}</h1>
          <p className="mt-4 max-w-[60ch] text-lg">
            Screened caregivers in {place}, for older parents, children, new mothers and anyone who needs a hand at home.
            {low?.shift && <> Care starts from {formatNaira(low.shift.priceKobo)} a day{low.monthly ? <>, or {formatNaira(low.monthly.priceKobo)} a month</> : null}, booked and paid online.</>}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href={book} className={primaryButton}>
              Request care in {lga.name}
            </Link>
            <Link href="/pricing" className={secondaryButton}>
              See prices
            </Link>
          </div>
        </div>
      </section>
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-12 sm:py-16">
        {rates && (
          <section aria-labelledby="services">
            <h2 id="services" className="text-3xl">Care available in {lga.name}</h2>
            <div className="mt-6">
              <ServiceCards rates={rates} />
            </div>
          </section>
        )}
        <section aria-labelledby="how">
          <h2 id="how" className="text-3xl">How booking works</h2>
          <div className="mt-6">
            <BookingSteps />
          </div>
        </section>
        <section aria-labelledby="questions">
          <h2 id="questions" className="text-3xl">Common questions</h2>
          <div className="mt-6">
            <QuestionList items={questions} />
          </div>
        </section>
        {nearby.length > 0 && (
          <section aria-labelledby="nearby">
            <h2 id="nearby" className="text-3xl">Also open in {where}</h2>
            <div className="mt-6">
              <LgaChips lgas={nearby} />
            </div>
          </section>
        )}
      </div>
      <CallToAction title={`Arrange care in ${lga.name}`} body="Tell us what you need. It takes a few minutes, and you see every price before you pay." href={book} label="Start a request" secondary={{ href: "/contact", label: "Talk to us" }} />
    </>
  )
}
