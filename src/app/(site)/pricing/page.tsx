import Link from "next/link"
import {
  CallToAction,
  CancellationList,
  CarePackageCards,
  H2,
  NonClinicalNotice,
  PackagesTable,
  PageIntro,
  PricesUnavailable,
  Section,
  feeSentence,
} from "@/components/site/blocks"
import { PriceEstimator } from "@/components/site/price-estimator"
import { BOOK_CARE_HREF, CONTACT_HREF, CUSTOM_PLACEMENT_HREF } from "@/components/site/links"
import { primaryButton } from "@/components/site/site-header"
import { formatNaira } from "@/lib/money"
import { getPublicRates, percent } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Pricing",
  description:
    "Clear daily, weekly and monthly prices for home care in Nigeria, hospital accompaniment and bedside companionship, and custom caregiver placement.",
  path: "/pricing",
})

export default async function PricingPage() {
  const rates = await getPublicRates()

  return (
    <>
      <PageIntro title="Clear pricing for dependable care">
        <p>
          You should understand what care costs before you arrange it. Our rates depend on the type of support, the
          caregiver&apos;s relevant experience and the agreed schedule.
        </p>
        <p className="text-muted-foreground">These are our standard starting rates for regular daytime care.</p>
      </PageIntro>

      {!rates ? (
        <Section>
          <PricesUnavailable />
        </Section>
      ) : (
        <>
          <Section id="packages" className="bg-surface">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
              <div>
                <H2>Standard home-care packages</H2>
                <ul className="mt-5 flex list-disc flex-col gap-2 pl-5 text-lg text-muted-foreground">
                  <li>Daily: one 8-hour daytime shift.</li>
                  <li>Weekly: five working days, 8 hours a day.</li>
                  <li>Monthly: twenty working days, 8 hours a day.</li>
                </ul>
                <p className="mt-5 max-w-[48ch] text-muted-foreground">
                  These are live-out daytime arrangements. Weekly and monthly care costs less than booking the same number of
                  single days. Prices are in naira.
                </p>
              </div>
              <PackagesTable rates={rates} />
            </div>
          </Section>

          {rates.carePackages.length > 0 && (
            <Section id="care-packages">
              <H2>Care packages</H2>
              <p className="mt-3 mb-8 max-w-[60ch] text-lg text-muted-foreground">
                Monthly care that combines services, from one caregiver: 20 working days a month, 8 hours a day. The payment and
                protection fee is added on top, as for any booking.
              </p>
              <CarePackageCards rates={rates} />
            </Section>
          )}

          <Section id="notes">
            <div className="grid gap-10 lg:grid-cols-2">
              <div>
                <H2>What to know about prices</H2>
                <ul className="mt-6 flex list-disc flex-col gap-3 pl-5 text-lg">
                  <li>
                    The final price may differ if the care involves extra responsibilities, specialist experience, more hours
                    or a more complex arrangement.
                  </li>
                  <li>Special-needs bookings depend on an individual assessment and a suitable caregiver being available.</li>
                  {rates.weekendUpliftBps > 0 && (
                    <li>
                      Care days on a Saturday or Sunday cost {percent(rates.weekendUpliftBps)} more
                      {rates.holidayUpliftBps > 0 ? `, and days on a public holiday ${percent(rates.holidayUpliftBps)} more` : ""}. The extra is
                      added only to those days, and shows in your price before you book.
                    </li>
                  )}
                  <li>Overnight, live-in and urgent care are quoted separately.</li>
                  <li>You agree the duties and schedule before the booking is confirmed.</li>
                  <li>{feeSentence(rates)}</li>
                </ul>
              </div>
              <div>
                <H2>Hospital support</H2>
                <ul className="mt-6 flex list-disc flex-col gap-3 pl-5 text-lg">
                  <li>
                    Round-the-clock bedside companionship needs two caregivers on separate 12-hour shifts. It is never one
                    caregiver working 24 hours. We arrange it with you.
                  </li>
                  <li>Hospital and appointment prices cover non-medical company and practical help only.</li>
                  <li>Food, accommodation or other expenses are agreed separately where they apply.</li>
                </ul>
              </div>
            </div>
          </Section>

          <Section id="placement" className="bg-surface">
            <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
              <div>
                <H2>Custom caregiver placement</H2>
                <p className="mt-4 max-w-[58ch] text-lg">
                  A one-time recruitment and placement fee, from ₦150,000, for long-term, live-in, direct employment or
                  relocation arrangements. The caregiver&apos;s salary and any actual relocation or transport costs are
                  separate. More complex requests may be quoted separately.
                </p>
              </div>
              <div>
                <Link href={CUSTOM_PLACEMENT_HREF} className={primaryButton}>
                  Request a custom placement
                </Link>
              </div>
            </div>
          </Section>

          <Section id="estimate">
            <H2>Estimate your total</H2>
            <p className="mt-3 mb-8 max-w-[60ch] text-lg text-muted-foreground">
              Choose a service and daily, weekly or monthly care to see the full price, including the fee.
            </p>
            <PriceEstimator
              bookHref={BOOK_CARE_HREF}
              rates={{
                services: [...rates.services, ...rates.carePackages].map(({ code, name, transportAtCost }) => ({ code, name, transportAtCost })),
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
                    <strong>Transport:</strong> the caregiver covers their own journey to and from the agreed place of work.
                    If the care needs them to travel somewhere else, you pay that cost, discussed and agreed in advance.
                  </li>
                </ul>
                <p className="mt-6 text-muted-foreground">
                  Other out-of-pocket expenses are not included unless they are stated in your booking confirmation.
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

      <Section>
        <NonClinicalNotice />
      </Section>

      <CallToAction
        title="Request a custom care quote"
        body="Specific support needs, overnight help, a different schedule or a caregiver with particular training? Tell us and we will assess it and send a quote."
        href={`${CONTACT_HREF}?reason=pricing`}
        label="Request a care quote"
      />
    </>
  )
}
