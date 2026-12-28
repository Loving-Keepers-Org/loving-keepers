import { X } from "lucide-react"
import {
  CallToAction,
  CancellationList,
  CheckList,
  H2,
  PackagesTable,
  PageIntro,
  PricesUnavailable,
  Section,
  feeSentence,
} from "@/components/site/blocks"
import { PriceEstimator } from "@/components/site/price-estimator"
import { BOOK_CARE_HREF } from "@/components/site/links"
import { SERVICE_DETAIL, SERVICE_GROUPS } from "@/content/services"
import { formatNaira } from "@/lib/money"
import { getPublicRates, percent } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Services and prices",
  description:
    "Daily, weekly and monthly prices for caregivers in Nigeria: elderly support, childcare, appointment accompaniment, postpartum help, special-needs companions and domestic help.",
  path: "/services",
})

export default async function ServicesPage() {
  const rates = await getPublicRates()
  const ordered = rates
    ? [
        ...SERVICE_GROUPS.flatMap((g) => g.codes.map((c) => rates.services.find((s) => s.code === c)).filter((s) => !!s)),
        ...rates.services.filter((s) => !SERVICE_GROUPS.some((g) => g.codes.includes(s.code))),
      ]
    : []

  return (
    <>
      <PageIntro title="Services and prices">
        <p>
          Everyday, non-clinical care at home, booked by the day, week or month. Every price on this page comes from
          our current rate card.
        </p>
        {rates && (
          <p className="text-muted-foreground">
            {feeSentence(rates)}
          </p>
        )}
      </PageIntro>

      {!rates ? (
        <Section>
          <PricesUnavailable />
        </Section>
      ) : (
        <>
          <Section id="estimate">
            <H2>Estimate your total</H2>
            <p className="mt-3 mb-8 max-w-[60ch] text-lg text-muted-foreground">
              Choose daily, weekly or monthly care and see the full price, including the fee.
            </p>
            <PriceEstimator
              bookHref={BOOK_CARE_HREF}
              rates={{
                services: rates.services.map(({ code, name, transportAtCost }) => ({ code, name, transportAtCost })),
                packages: rates.packages.map(({ code, name, kind, priceKobo, specialNeedsUplift, serviceCode }) => ({
                  code,
                  name,
                  kind,
                  priceKobo,
                  specialNeedsUplift,
                  serviceCode,
                })),
                areas: rates.areas,
                feeBps: rates.familyFeeBps,
                specialNeedsUpliftBps: rates.specialNeedsUpliftBps,
                careAssessmentFeeKobo: rates.careAssessmentFeeKobo,
              }}
            />
          </Section>

          <Section id="packages" className="bg-surface">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
              <div>
                <H2>Daily, weekly and monthly prices</H2>
                <ul className="mt-5 flex list-disc flex-col gap-2 pl-5 text-lg text-muted-foreground">
                  <li>A day is one 8-hour daytime shift.</li>
                  <li>A week is five working days, 8 hours a day.</li>
                  <li>A month is twenty working days, 8 hours a day.</li>
                  <li>Weekly and monthly care costs less than booking the same days one at a time.</li>
                </ul>
                <p className="mt-5 max-w-[48ch] text-muted-foreground">
                  Overnight, live-in, weekend, public holiday and urgent care are priced separately. So is care with extra
                  duties or hours. Message us for a quote. Round-the-clock hospital companionship needs two caregivers on
                  separate 12-hour shifts, and we arrange it with you.
                </p>
              </div>
              <PackagesTable rates={rates} />
            </div>
          </Section>

          <Section id="services">
            <H2>What each service includes</H2>
            <div className="mt-10 flex flex-col gap-6">
              {ordered.map((s) => {
                const detail = SERVICE_DETAIL[s.code]
                return (
                  <article
                    key={s.code}
                    id={s.code}
                    className="scroll-mt-4 grid gap-6 rounded-xl bg-surface p-6 sm:p-8 lg:grid-cols-[1fr_1.4fr]"
                  >
                    <div>
                      <h3 className="text-2xl">{s.name}</h3>
                      <p className="mt-4">{detail?.goodFor ?? s.description}</p>
                      {s.needsReview && (
                        <p className="mt-3 text-muted-foreground">
                          A coordinator talks with you before matching, to understand the care needed.
                        </p>
                      )}
                    </div>
                    {detail && (
                      <div className="grid gap-6 sm:grid-cols-2">
                        <div>
                          <h4 className="font-bold">What&apos;s included</h4>
                          <CheckList className="mt-3" items={detail.includes} />
                        </div>
                        <div>
                          <h4 className="font-bold">Not included</h4>
                          <ul className="mt-3 flex flex-col gap-3">
                            {detail.notIncluded.map((n) => (
                              <li key={n} className="flex gap-3 text-muted-foreground">
                                <X aria-hidden className="mt-1 size-5 shrink-0" />
                                {n}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </Section>


          <Section id="fees" className="bg-surface">
            <div className="grid gap-10 lg:grid-cols-2">
              <div>
                <H2>Fees, in full</H2>
                <ul className="mt-6 flex flex-col gap-4 text-lg">
                  <li>
                    <strong>Payment and protection fee:</strong> {percent(rates.familyFeeBps.local)} of the service price,
                    or {percent(rates.familyFeeBps.international)} for cards issued outside Nigeria.
                  </li>
                  <li>
                    <strong>Care assessment fee:</strong> {formatNaira(rates.careAssessmentFeeKobo)}, once, for bookings
                    from abroad and for special-needs care. It is taken off your first booking.
                  </li>
                  <li>
                    <strong>Transport:</strong> the caregiver covers their own journey to and from the place of work. If
                    the care needs them to travel somewhere else, such as to an appointment, you pay that cost, agreed
                    with you in advance.
                  </li>
                </ul>
                <p className="mt-6 text-muted-foreground">
                  The caregiver&apos;s pay comes out of the service price. There are no other charges.
                </p>
              </div>
              <div>
                <H2>If you need to cancel</H2>
                <div className="mt-6 text-lg">
                  <CancellationList rules={rates.familyCancellation} />
                </div>
                <p className="mt-6 text-muted-foreground">
                  If the caregiver cancels or doesn&apos;t arrive, you get a replacement or a full refund.
                </p>
              </div>
            </div>
          </Section>
        </>
      )}

      <CallToAction
        title="Ready to book?"
        body="Create an account, add who the care is for and choose your days. You see the exact price before you pay."
      />
    </>
  )
}
