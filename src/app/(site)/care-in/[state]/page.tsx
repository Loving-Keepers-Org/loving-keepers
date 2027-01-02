import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CallToAction, QuestionList } from "@/components/site/blocks"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { BookingSteps, LgaChips, placeData, ServiceCards } from "@/components/seo/place-blocks"
import { commonQuestions } from "@/content/seo"
import { getPublicRates } from "@/lib/public/rates"
import { findOpenState, getOpenStates, listNames, stateLabel } from "@/lib/seo/areas"
import { faqData, JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

type Params = Promise<{ state: string }>

export async function generateStaticParams() {
  return (await getOpenStates()).map((s) => ({ state: s.slug }))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const state = await findOpenState((await params).state)
  if (!state) return {}
  const where = stateLabel(state.state)
  return pageMetadata({
    title: `Home care in ${where}`,
    description: `Elderly care, childcare, mother and baby support, hospital support and more at home in ${listNames(state.lgas.map((l) => l.name))}, ${where}. Screened caregivers, booked online.`,
    path: `/care-in/${state.slug}`,
  })
}

export default async function StatePage({ params }: { params: Params }) {
  const [state, rates] = await Promise.all([findOpenState((await params).state), getPublicRates()])
  if (!state) notFound()
  const where = stateLabel(state.state)
  const places = listNames(state.lgas.map((l) => l.name))
  const questions = commonQuestions(rates, [
    { q: `Which parts of ${where} do you cover?`, a: `We currently arrange care in ${places}. We open new areas as more caregivers are approved there.` },
  ])
  const path = `/care-in/${state.slug}`
  const data = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Home care in ${where}`,
    url: `${SITE_URL}${path}`,
    about: { "@type": "Service", serviceType: "Home care", provider: ORGANIZATION_REF, areaServed: state.lgas.map((l) => placeData(l.name, where)) },
  }
  const faq = faqData(questions)

  return (
    <>
      <JsonLd data={faq ? [data, faq] : data} />
      <section className="bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs items={[{ name: "Where we provide care", path: "/care-in" }, { name: where, path }]} />
          <h1 className="mt-6 text-4xl sm:text-5xl">Home care in {where}</h1>
          <p className="mt-4 max-w-[60ch] text-lg">
            Screened caregivers for older parents, children, new mothers and anyone who needs a hand at home, now in {places}.
          </p>
          <div className="mt-6">
            <LgaChips lgas={state.lgas} />
          </div>
        </div>
      </section>
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-12 sm:py-16">
        {rates && (
          <section aria-labelledby="services">
            <h2 id="services" className="text-3xl">Care we arrange in {where}</h2>
            <div className="mt-6">
              <ServiceCards rates={rates} hrefFor={(_, slug) => `/services/${slug}/in/${state.slug}`} />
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
      </div>
      <CallToAction title={`Arrange care in ${where}`} body="Tell us what you need. It takes a few minutes, and you see every price before you pay." secondary={{ href: "/pricing", label: "See prices" }} />
    </>
  )
}
