import Image from "next/image"
import Link from "next/link"
import { X } from "lucide-react"
import { CallToAction, CarePackageCards, CheckList, MoreLink, NonClinicalNotice, PageIntro } from "@/components/site/blocks"
import { CUSTOM_PLACEMENT_HREF, HOSPITAL_SUPPORT_HREF } from "@/components/site/links"
import { primaryButton, secondaryButton } from "@/components/site/site-header"
import { HOSPITAL_SERVICE, SERVICE_DETAIL, SERVICE_GROUPS } from "@/content/services"
import { formatNaira } from "@/lib/money"
import { getPublicRates, type PublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"
import { servicePhoto } from "@/lib/site/service-photos"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Our services",
  description:
    "Elderly care and companionship, personal care, childcare, mother and baby support, special-needs support, daily living help, hospital accompaniment and custom caregiver placement in Nigeria.",
  path: "/services",
})

type Service = PublicRates["services"][number]

/** "From ₦18,000 a day", from the service's own plans. */
function fromLine(rates: PublicRates | null, code: string) {
  if (!rates) return null
  const plans = rates.packages.filter((p) => p.serviceCode === code || p.serviceCode === null)
  const daily = plans.filter((p) => p.kind === "shift")
  const pool = daily.length ? daily : plans
  if (!pool.length) return null
  const low = pool.reduce((a, b) => (b.priceKobo < a.priceKobo ? b : a))
  return `From ${formatNaira(low.priceKobo)} ${low.kind === "monthly" ? "a month" : low.kind === "weekly" ? "a week" : "a day"}`
}

export default async function ServicesPage() {
  const rates = await getPublicRates()
  const all = rates?.services ?? []
  // The order families see on the site, then anything new the content file doesn't know yet.
  const ordered = [
    ...SERVICE_GROUPS.flatMap((g) => g.codes).flatMap((c) => all.filter((s) => s.code === c)),
    ...all.filter((s) => !SERVICE_GROUPS.some((g) => g.codes.includes(s.code))),
  ]
  const hospital = ordered.find((s) => s.code === HOSPITAL_SERVICE)
  const others = ordered.filter((s) => s.code !== HOSPITAL_SERVICE)

  return (
    <>
      <PageIntro title="Care services designed around your needs">
        <p>
          Care is not the same for everyone. Some people need company and everyday help; others need more personal support
          or a caregiver with specific training and experience.
        </p>
        <p className="text-muted-foreground">We agree the exact duties and arrangements with you before a booking is confirmed.</p>
      </PageIntro>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-12 sm:py-16">
        <NonClinicalNotice />

        {hospital && (
          <section id={hospital.code} className="scroll-mt-4 rounded-[20px] bg-foreground p-6 text-white sm:p-10 [&_:focus-visible]:outline-white">
            <p className="font-bold text-white/80">Featured service</p>
            <h2 className="mt-3 max-w-[24ch] text-3xl text-white sm:text-4xl">You can&apos;t always be there. We can help you be there in another way.</h2>
            <p className="mt-2 font-bold text-white/90">{hospital.name}</p>
            <p className="mt-4 max-w-[60ch] text-lg text-white/85">{SERVICE_DETAIL[hospital.code]?.intro ?? hospital.description}</p>
            <div className="mt-8">
              <ServiceDetailBody service={hospital} tone="dark" />
            </div>
            <p className="mt-6 text-white/85">
              Day shift: 12 hours. Night shift: 12 hours. Round-the-clock care: two caregivers on separate 12-hour shifts.
              {fromLine(rates, hospital.code) && ` ${fromLine(rates, hospital.code)}.`}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href={HOSPITAL_SUPPORT_HREF}
                className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-white px-5 font-bold text-foreground transition-colors hover:bg-white/90"
              >
                Request hospital support
              </Link>
              <Link href="/pricing#packages" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                See hospital prices
              </Link>
            </div>
          </section>
        )}

        {others.map((s) => (
          <article key={s.code} id={s.code} className="scroll-mt-4 grid gap-6 rounded-[20px] bg-surface p-6 ring-1 ring-line sm:p-8 lg:grid-cols-[1fr_1.5fr]">
            <div>
              <Image src={servicePhoto(s.code)} alt="" placeholder="blur" sizes="(min-width: 1024px) 400px, 100vw" className="aspect-[3/2] w-full rounded-xl object-cover" />
              <h2 className="mt-5 text-2xl sm:text-3xl">{s.name}</h2>
              {fromLine(rates, s.code) && <p className="mt-2 font-bold">{fromLine(rates, s.code)}</p>}
              <p className="mt-3">{SERVICE_DETAIL[s.code]?.intro ?? s.description}</p>
              {s.needsReview && <p className="mt-3 text-muted-foreground">A coordinator reviews the request with you before matching.</p>}
              <Link href={`/book?service=${s.code}`} className={`${secondaryButton} mt-6`}>
                Book this service
              </Link>
            </div>
            <ServiceDetailBody service={s} />
          </article>
        ))}

        {rates && rates.carePackages.length > 0 && (
          <section id="care-packages" aria-labelledby="care-packages-title" className="scroll-mt-4 pt-6">
            <h2 id="care-packages-title" className="text-3xl sm:text-4xl">
              Care packages
            </h2>
            <p className="mt-3 mb-6 max-w-[60ch] text-lg text-muted-foreground">
              Monthly care that combines services, from one caregiver who is approved for all of them. Each month is 20
              working days, 8 hours a day.
            </p>
            <CarePackageCards rates={rates} />
          </section>
        )}

        <article id="custom-placement" className="scroll-mt-4 grid gap-6 rounded-[20px] bg-mist p-6 sm:p-8 lg:grid-cols-[1fr_1.5fr] lg:items-center">
          <div>
            <h2 className="text-2xl sm:text-3xl">Custom caregiver placement</h2>
            <p className="mt-2 font-bold">From ₦150,000, a one-time placement fee</p>
          </div>
          <div>
            <p className="text-lg">
              For families who need a dedicated caregiver for a long-term, live-in, direct employment or relocation
              arrangement. We source, screen and shortlist candidates and help coordinate the placement. The caregiver&apos;s
              salary and any relocation or transport costs are separate.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href={CUSTOM_PLACEMENT_HREF} className={primaryButton}>
                Request a custom placement
              </Link>
              <MoreLink href={CUSTOM_PLACEMENT_HREF}>How placement works</MoreLink>
            </div>
          </div>
        </article>
      </div>

      <CallToAction
        title="Need something different?"
        body="Choose any mix of help, daytime, overnight, live-in or round-the-clock care, on the days and hours that suit you. A coordinator prices it for you."
        href="/build-your-care"
        label="Build your care"
        secondary={{ href: "/pricing", label: "See prices" }}
      />
    </>
  )
}

function ServiceDetailBody({ service, tone = "light" }: { service: Service; tone?: "light" | "dark" }) {
  const detail = SERVICE_DETAIL[service.code]
  if (!detail) return <p>{service.description}</p>
  const muted = tone === "dark" ? "text-white/80" : "text-muted-foreground"
  return (
    <div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="font-bold">Possible support includes</h3>
          <CheckList className="mt-3" tone={tone === "dark" ? "inherit" : "accent"} items={detail.includes} />
        </div>
        <div>
          <h3 className="font-bold">Not included</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {detail.notIncluded.map((n) => (
              <li key={n} className={`flex gap-3 ${muted}`}>
                <X aria-hidden className="mt-1 size-5 shrink-0" />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {detail.note && <p className={`mt-6 ${muted}`}>{detail.note}</p>}
    </div>
  )
}
