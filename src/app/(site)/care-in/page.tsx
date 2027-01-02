import Link from "next/link"
import { CallToAction } from "@/components/site/blocks"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { LgaChips } from "@/components/seo/place-blocks"
import { getOpenStates, stateLabel } from "@/lib/seo/areas"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Where we provide care",
  description: "The states and local government areas where Loving Keepers arranges home care now, and how to join the waiting list for new areas in Nigeria.",
  path: "/care-in",
})

export default async function CareInPage() {
  const states = await getOpenStates()
  return (
    <>
      <section className="bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs items={[{ name: "Where we provide care", path: "/care-in" }]} />
          <h1 className="mt-6 text-4xl sm:text-5xl">Where we provide care</h1>
          <p className="mt-4 max-w-[60ch] text-lg">
            We open an area once enough caregivers there have passed our checks, so families can always find someone free.
            These are the places open now.
          </p>
        </div>
      </section>
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-12 sm:py-16">
        {states.length === 0 ? (
          <p className="rounded-xl bg-card p-6 text-muted-foreground">The list of open areas could not be loaded. Refresh the page, or start a request and choose your area.</p>
        ) : (
          states.map((s) => (
            <section key={s.slug} aria-labelledby={`st-${s.slug}`}>
              <h2 id={`st-${s.slug}`} className="text-3xl">
                <Link href={`/care-in/${s.slug}`} className="underline-offset-4 hover:underline">
                  {stateLabel(s.state)}
                </Link>
              </h2>
              <div className="mt-4">
                <LgaChips lgas={s.lgas} />
              </div>
            </section>
          ))
        )}
        <section aria-labelledby="not-listed" className="rounded-[20px] bg-surface p-6 ring-1 ring-line sm:p-8">
          <h2 id="not-listed" className="text-2xl">Your area isn&apos;t listed?</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">
            Start a request and choose your state and local government area. If we can&apos;t serve it yet, you can join the
            waiting list and we&apos;ll email you when it opens. Caregivers in your area can also{" "}
            <Link href="/for-caregivers" className="font-bold text-foreground underline underline-offset-4">apply to join</Link>, which helps it open sooner.
          </p>
        </section>
      </div>
      <CallToAction title="Ready to arrange care?" body="Tell us what you need. It takes a few minutes, and you see every price before you pay." secondary={{ href: "/services", label: "See services" }} />
    </>
  )
}
