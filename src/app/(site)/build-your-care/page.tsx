import Link from "next/link"
import { CheckList, H2, NonClinicalNotice, PageIntro, PricesUnavailable, Section } from "@/components/site/blocks"
import { CustomCareForm } from "@/components/site/custom-care-form"
import { getPublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"
import { lagosToday } from "@/lib/validation/quote"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Build your care",
  description:
    "Describe the care you need in your own way: any mix of services, daytime, overnight, live-in or round-the-clock, on the days and hours that suit you. A Loving Keepers coordinator prices it for you.",
  path: "/build-your-care",
})

const STEPS = [
  "Tell us who the care is for, the help they need and when.",
  "If it fits one of our standard plans, we show you, so you can book it straight away.",
  "Otherwise a coordinator reviews it, may call you to talk it through, and emails you a quote.",
  "Accept the quote and we match you with a checked caregiver. You pay only when you choose one.",
]

export default async function BuildYourCarePage() {
  const rates = await getPublicRates()
  return (
    <>
      <PageIntro title="Build your care">
        <p>
          Every family is different. Choose any mix of help, daytime, overnight, live-in or round-the-clock care, on the days and hours that suit
          you, and tell us what you would like in a caregiver.
        </p>
        <p className="text-muted-foreground">
          Looking for regular daytime care?{" "}
          <Link href="/pricing" className="font-bold text-foreground underline underline-offset-4">
            See our standard prices
          </Link>
          .
        </p>
      </PageIntro>

      <section id="request" className="scroll-mt-4 bg-mist">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:py-20 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
          <div className="flex flex-col gap-5">
            <H2>How it works</H2>
            <CheckList items={STEPS} />
            <NonClinicalNotice />
          </div>
          {rates ? (
            <CustomCareForm
              today={lagosToday()}
              offer={{
                services: rates.services.map(({ code, name, description }) => ({ code, name, description })),
                carePackages: rates.carePackages.map(({ code, name, components }) => ({ code, name, components })),
                packages: rates.packages.map(({ serviceCode, kind, days, hours, priceKobo }) => ({ serviceCode, kind, days, hours, priceKobo })),
              }}
            />
          ) : (
            <PricesUnavailable />
          )}
        </div>
      </section>

      <Section>
        <H2>Need a caregiver to employ directly?</H2>
        <p className="mt-3 max-w-[60ch] text-lg">
          For a long-term live-in caregiver your family employs, our{" "}
          <Link href="/custom-placement" className="font-bold underline underline-offset-4">
            custom placement service
          </Link>{" "}
          finds, screens and shortlists candidates for a one-time fee.
        </p>
      </Section>
    </>
  )
}
