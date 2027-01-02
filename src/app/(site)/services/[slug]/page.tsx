import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CallToAction, NonClinicalNotice, QuestionList } from "@/components/site/blocks"
import { ServiceDetailBody } from "@/components/site/service-detail"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { ServicePlans, servicePlans } from "@/components/seo/service-plans"
import { BookingSteps, LgaChips } from "@/components/seo/place-blocks"
import { commonQuestions, ServedPlacesNote } from "@/content/seo"
import { SERVICE_DETAIL, SERVICE_SLUG, serviceCodeForSlug, serviceHref } from "@/content/services"
import { fromLine } from "@/lib/public/from-price"
import { getPublicRates } from "@/lib/public/rates"
import { getOpenStates, stateLabel } from "@/lib/seo/areas"
import { faqData, JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"
import { servicePhoto } from "@/lib/site/service-photos"

export const revalidate = 600

export function generateStaticParams() {
  return Object.values(SERVICE_SLUG).map((slug) => ({ slug }))
}

async function load(slug: string) {
  const code = serviceCodeForSlug(slug)
  if (!code) return null
  const rates = await getPublicRates()
  const service = rates?.services.find((s) => s.code === code)
  if (!rates || !service) return null
  return { code, rates, service }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const found = await load(slug)
  if (!found) return {}
  const { service, rates, code } = found
  const price = fromLine(rates, code)
  return pageMetadata({
    title: `${service.name} at home in Nigeria`,
    description: `${SERVICE_DETAIL[code]?.summary ?? service.description}${price ? ` ${price}.` : ""} Screened caregivers, booked and paid online.`,
    path: `/services/${slug}`,
  })
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const found = await load(slug)
  if (!found) notFound()
  const { code, rates, service } = found
  const detail = SERVICE_DETAIL[code]
  const states = await getOpenStates()
  const price = fromLine(rates, code)
  const plans = servicePlans(rates, code)
  const questions = commonQuestions(rates)
  const others = rates.services.filter((s) => s.code !== code && SERVICE_SLUG[s.code])
  const path = `/services/${slug}`

  const serviceData = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${SITE_URL}${path}#service`,
    name: service.name,
    serviceType: service.name,
    description: detail?.intro ?? service.description,
    url: `${SITE_URL}${path}`,
    provider: ORGANIZATION_REF,
    areaServed: states.length
      ? states.map((s) => ({ "@type": "State", name: stateLabel(s.state), containedInPlace: { "@type": "Country", name: "Nigeria" } }))
      : { "@type": "Country", name: "Nigeria" },
    ...(plans.length && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "NGN",
        lowPrice: Math.min(...plans.map((p) => p.priceKobo)) / 100,
        highPrice: Math.max(...plans.map((p) => p.priceKobo)) / 100,
        offerCount: plans.length,
      },
    }),
  }
  const faq = faqData(questions)

  return (
    <>
      <JsonLd data={faq ? [serviceData, faq] : serviceData} />
      <section className="bg-mist">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Breadcrumbs items={[{ name: "Services", path: "/services" }, { name: service.name, path }]} />
            <h1 className="mt-6 text-4xl sm:text-5xl">{service.name}</h1>
            <p className="mt-4 max-w-[60ch] text-lg">{detail?.intro ?? service.description}</p>
            {price && <p className="mt-4 text-xl font-bold">{price}</p>}
            {service.needsReview && <p className="mt-2 text-muted-foreground">Our team reviews the request with you before matching.</p>}
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href={`/book?service=${code}`} className={primaryButton}>
                Book {service.name.toLowerCase()}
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
          <p className="mt-3 max-w-[60ch] text-muted-foreground">
            Prices are for the caregiver&apos;s time. A payment and protection fee is added at checkout, and you see the full amount before you pay.{" "}
            <Link href="/pricing" className="font-bold text-foreground underline underline-offset-4">Full price list</Link>
          </p>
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

        {states.length > 0 && (
          <section aria-labelledby="where">
            <h2 id="where" className="text-3xl">Where we offer {service.name.toLowerCase()}</h2>
            <div className="mt-6 flex flex-col gap-6">
              {states.map((s) => (
                <div key={s.slug}>
                  <h3 className="text-xl">
                    <Link href={`${path}/in/${s.slug}`} className="underline-offset-4 hover:underline">
                      {service.name} in {stateLabel(s.state)}
                    </Link>
                  </h3>
                  <div className="mt-3">
                    <LgaChips lgas={s.lgas} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-6 max-w-[60ch] text-muted-foreground [&_a]:font-bold [&_a]:text-foreground [&_a]:underline">
              <ServedPlacesNote />
            </p>
          </section>
        )}

        <section aria-labelledby="questions">
          <h2 id="questions" className="text-3xl">Common questions</h2>
          <div className="mt-6">
            <QuestionList items={questions} />
          </div>
          <p className="mt-4">
            <Link href="/faq" className="font-bold underline underline-offset-4">All questions</Link>
          </p>
        </section>

        {others.length > 0 && (
          <section aria-labelledby="others">
            <h2 id="others" className="text-3xl">Other services</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((s) => (
                <li key={s.code}>
                  <Link href={serviceHref(s.code)} className="flex h-full flex-col gap-2 rounded-xl bg-surface p-5 ring-1 ring-line hover:ring-foreground">
                    <span className="text-lg font-bold">{s.name}</span>
                    <span className="text-muted-foreground">{SERVICE_DETAIL[s.code]?.summary ?? s.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <CallToAction
        title={`Ready to arrange ${service.name.toLowerCase()}?`}
        body="Tell us what you need. It takes a few minutes, and you see every price before you pay."
        href={`/book?service=${code}`}
        label="Start a request"
        secondary={{ href: "/contact", label: "Talk to us" }}
      />
    </>
  )
}
