import type { Metadata } from "next"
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
  startingIn,
} from "@/components/site/blocks"
import { PriceEstimator } from "@/components/site/price-estimator"
import { BOOK_CARE_HREF } from "@/components/site/links"
import { SERVICE_DETAIL, SERVICE_GROUPS } from "@/content/services"
import { formatNaira } from "@/lib/money"
import { getPublicRates, percent } from "@/lib/public/rates"

export const revalidate = 600

export const metadata: Metadata = {
  title: "Services and prices | Loving Keepers",
  description:
    "Hourly prices and shift, weekly and monthly packages for caregivers in Lagos: elderly support, childcare, appointment accompaniment, postpartum help, special-needs companions and domestic help.",
  alternates: { canonical: "/services" },
}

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
          Everyday, non-clinical care at home, by the hour or as a shift, week or month. Every price on this page comes
          from our current rate card.
        </p>
        {rates && (
          <p className="text-muted-foreground">
            Bookings are at least {rates.minHours} hours. {feeSentence(rates)}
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
              Choose a service or package and see the full price, including the fee.
            </p>
            <PriceEstimator
              bookHref={BOOK_CARE_HREF}
              rates={{
                services: rates.services.map(({ code, name, hourlyRateKobo, minHours, transportAtCost }) => ({
                  code,
                  name,
                  hourlyRateKobo,
                  minHours,
                  transportAtCost,
                })),
                packages: rates.packages.map(({ code, name, priceKobo, specialNeedsUplift }) => ({
                  code,
                  name,
                  priceKobo,
                  specialNeedsUplift,
                })),
                areas: rates.areas,
                feeBps: rates.familyFeeBps,
                specialNeedsUpliftBps: rates.specialNeedsUpliftBps,
                careAssessmentFeeKobo: rates.careAssessmentFeeKobo,
                minHours: rates.minHours,
              }}
            />
          </Section>

          <Section id="hourly" className="bg-surface">
            <H2>Care by the hour</H2>
            <div className="mt-10 flex flex-col gap-6">
              {ordered.map((s) => {
                const detail = SERVICE_DETAIL[s.code]
                const hours = Math.max(s.minHours, rates.minHours)
                return (
                  <article
                    key={s.code}
                    id={s.code}
                    className="scroll-mt-4 grid gap-6 rounded-xl bg-bg p-6 sm:p-8 lg:grid-cols-[1fr_1.4fr]"
                  >
                    <div>
                      <h3 className="text-2xl">{s.name}</h3>
                      <p className="mt-2 font-heading text-3xl font-extrabold tabular-nums">
                        {formatNaira(s.hourlyRateKobo)}
                        <span className="font-sans text-lg font-normal text-muted-foreground"> an hour</span>
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {hours} hours from {formatNaira(s.hourlyRateKobo * hours)}
                        {s.transportAtCost && ", plus transport at cost"}
                      </p>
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

          <Section id="packages">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <H2>Shifts, weeks and months</H2>
                <p className="mt-3 max-w-[48ch] text-lg text-muted-foreground">
                  For regular care, a package costs less than paying by the hour. Package prices are for any of our
                  non-clinical services.
                  {rates.specialNeedsUpliftBps > 0 &&
                    ` Monthly packages for special-needs care cost ${percent(rates.specialNeedsUpliftBps)} more.`}
                </p>
              </div>
              <PackagesTable rates={rates} />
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
                    <strong>Transport:</strong> charged at cost for appointment accompaniment.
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
            {rates.areas.length > 0 && <p className="mt-12 max-w-[65ch] text-lg">{startingIn(rates.areas)}</p>}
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
