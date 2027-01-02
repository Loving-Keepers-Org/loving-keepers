import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CallToAction, NonClinicalNotice, QuestionList } from "@/components/site/blocks"
import { ServiceDetailBody } from "@/components/site/service-detail"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { BookingSteps, LgaChips, placeData } from "@/components/seo/place-blocks"
import { ServicePlans, servicePlans } from "@/components/seo/service-plans"
import { commonQuestions } from "@/content/seo"
import { SERVICE_DETAIL, SERVICE_SLUG, serviceCodeForSlug } from "@/content/services"
import { fromLine } from "@/lib/public/from-price"
import { getPublicRates } from "@/lib/public/rates"
import { findOpenState, getOpenStates, listNames, stateLabel } from "@/lib/seo/areas"
import { faqData, JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"
import { servicePhoto } from "@/lib/site/service-photos"

export const revalidate = 600

type Params = Promise<{ slug: string; state: string }>

export async function generateStaticParams() {
  const states = await getOpenStates()
  return Object.values(SERVICE_SLUG).flatMap((slug) => states.map((s) => ({ slug, state: s.slug })))
}

async function load(slug: string, stateSlug: string) {
  const code = serviceCodeForSlug(slug)
  if (!code) return null
  const [rates, state] = await Promise.all([getPublicRates(), findOpenState(stateSlug)])
  const service = rates?.services.find((s) => s.code === code)
  if (!rates || !service || !state) return null
  return { code, rates, service, state }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, state: stateSlug } = await params
  const found = await load(slug, stateSlug)
  if (!found) return {}
  const { service, state, rates, code } = found
  const price = fromLine(rates, code)
  return pageMetadata({
    title: `${service.name} in ${stateLabel(state.state)}`,
    description: `${service.name} at home in ${listNames(state.lgas.map((l) => l.name))}, ${stateLabel(state.state)}.${price ? ` ${price}.` : ""} Screened caregivers, booked and paid online.`,
    path: `/services/${slug}/in/${state.slug}`,
  })
}

export default async function ServiceInStatePage({ params }: { params: Params }) {
  const { slug, state: stateSlug } = await params
  const found = await load(slug, stateSlug)
  if (!found) notFound()
  const { code, rates, service, state } = found
  const where = stateLabel(state.state)
  const places = listNames(state.lgas.map((l) => l.name))
  const price = fromLine(rates, code)
  const plans = servicePlans(rates, code)
  const questions = commonQuestions(rates, [
    {
      q: `Which parts of ${where} do you cover?`,
      a: `We currently arrange ${service.name.toLowerCase()} in ${places}. We open new areas as more caregivers are approved there.`,
    },
  ])
  const path = `/services/${slug}/in/${state.slug}`
  const serviceData = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${service.name} in ${where}`,
    serviceType: service.name,
    description: SERVICE_DETAIL[code]?.intro ?? service.description,
    url: `${SITE_URL}${path}`,
    provider: ORGANIZATION_REF,
    areaServed: state.lgas.map((l) => placeData(l.name, where)),
    ...(plans.length && {
      offers: { "@type": "AggregateOffer", priceCurrency: "NGN", lowPrice: Math.min(...plans.map((p) => p.priceKobo)) / 100, highPrice: Math.max(...plans.map((p) => p.priceKobo)) / 100, offerCount: plans.length },
    }),
  }
  const faq = faqData(questions)

  return (
    <>
      <JsonLd data={faq ? [serviceData, faq] : serviceData} />
      <section className="bg-mist">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Breadcrumbs
              items={[
                { name: "Services", path: "/services" },
                { name: service.name, path: `/services/${slug}` },
                { name: where, path },
              ]}
            />
            <h1 className="mt-6 text-4xl sm:text-5xl">
              {service.name} in {where}
            </h1>
            <p className="mt-4 max-w-[60ch] text-lg">
              {SERVICE_DETAIL[code]?.summary ?? service.description} Available now in {places}.
            </p>
            {price && <p className="mt-4 text-xl font-bold">{price}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href={`/book?service=${code}`} className={primaryButton}>
                Book in {where}
              </Link>
              <Link href="#prices" className={secondaryButton}>
                See prices
              </Link>
            </div>
          </div>
          <Image src={servicePhoto(code)} alt="" priority placeholder="blur" sizes="(min-width: 1024px) 520px, 100vw" className="aspect-[3/2] w-full rounded-[20px] object-cover" />
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-12 sm:py-16">
        <section aria-labelledby="areas">
          <h2 id="areas" className="text-3xl">Areas we cover in {where}</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">Choose your area to see everything we offer there.</p>
          <div className="mt-6">
            <LgaChips lgas={state.lgas} />
          </div>
        </section>

        <section aria-labelledby="included">
          <h2 id="included" className="text-3xl">What&apos;s included</h2>
          <div className="mt-6 rounded-[20px] bg-surface p-6 ring-1 ring-line sm:p-8">
            <ServiceDetailBody code={code} description={service.description} />
          </div>
          <div className="mt-6">
            <NonClinicalNotice />
          </div>
        </section>

        <section id="prices" aria-labelledby="prices-title" className="scroll-mt-4">
          <h2 id="prices-title" className="text-3xl">Plans and prices</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">The same prices apply across every area we serve. A payment and protection fee is added at checkout.</p>
          <div className="mt-6">
            <ServicePlans rates={rates} code={code} />
          </div>
        </section>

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
      </div>

      <CallToAction
        title={`Arrange ${service.name.toLowerCase()} in ${where}`}
        body="Tell us what you need. It takes a few minutes, and you see every price before you pay."
        href={`/book?service=${code}`}
        label="Start a request"
        secondary={{ href: `/care-in/${state.slug}`, label: `All care in ${where}` }}
      />
    </>
  )
}
