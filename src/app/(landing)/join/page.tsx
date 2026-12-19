import Image from "next/image"
import Link from "next/link"
import { BadgeCheck, CalendarClock, HandCoins, ShieldCheck } from "lucide-react"
import { Wordmark } from "@/components/brand/wordmark"
import { CheckList, H2, QuestionList, Section } from "@/components/site/blocks"
import { WaitlistForm } from "@/components/site/waitlist-form"
import { caregiverQuestions } from "@/content/faq"
import portrait from "@/assets/photos/caregiver-portrait.jpg"
import { applyBps, formatNaira } from "@/lib/money"
import { getPublicRates, lowestByKind, percent } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Join our caregiver waitlist",
  description:
    "Caregivers in Nigeria: join the Loving Keepers waitlist and be among the first we invite to apply. Choose your services and hours, see the pay before you accept, and get paid after each visit.",
  path: "/join",
})

const STEPS = [
  { title: "Join the waitlist", body: "Two minutes, on your phone. No documents yet." },
  { title: "We contact you", body: "When we open in your area, a coordinator calls or messages you." },
  { title: "Apply and get checked", body: "Upload your ID, add two references, and meet us for a short interview." },
  { title: "Start getting offers", body: "Accept the bookings that suit you. You're paid after each visit." },
]

export default async function JoinPage() {
  const rates = await getPublicRates()
  const keep = rates ? percent(10000 - rates.commissionBps.shift) : null
  // Pay for a day of care and the best monthly pay, to give a feel for earnings without overpromising.
  const earn = (p: { priceKobo: number; commissionBps: number }) => p.priceKobo - applyBps(p.priceKobo, p.commissionBps)
  const day = rates ? lowestByKind(rates).shift : undefined
  const monthly = rates?.packages.filter((p) => p.kind === "monthly") ?? []
  const dayPay = day ? earn(day) : null
  const topMonthly = monthly.length ? Math.max(...monthly.map(earn)) : null

  const perks = [
    { icon: HandCoins, title: keep ? `Keep ${keep} of the price` : "Fair, clear pay", body: "See exactly what you'll earn before you accept a booking. The family's fee never comes out of your pay." },
    { icon: CalendarClock, title: "Your hours, your areas", body: "Choose the services you offer, where you travel to and when you're free. Say yes only to what suits you." },
    { icon: BadgeCheck, title: "Paid after every visit", body: "Straight to your own bank account, a short time after you check out." },
    { icon: ShieldCheck, title: "Never on your own", body: "A coordinator supports you on every booking, and the emergency button reaches them at once." },
  ]

  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Wordmark tone="white" className="max-lg:hidden" />
          <Wordmark className="lg:hidden" />
          <Link href="/for-caregivers" className="inline-flex min-h-11 items-center font-bold underline-offset-4 hover:underline lg:text-white">
            About the work
          </Link>
        </div>
      </header>

      <main id="main">
        <section className="relative isolate bg-background lg:bg-foreground">
          <div className="absolute inset-y-0 left-0 -z-10 hidden w-[55%] lg:block">
            <Image src={portrait} alt="" priority fill sizes="55vw" placeholder="blur" className="object-cover object-[50%_30%]" />
            <div aria-hidden className="absolute inset-0 bg-linear-to-r from-foreground/70 via-foreground/45 to-foreground/90" />
          </div>
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-24 pb-16 sm:px-8 lg:min-h-[min(100svh,920px)] lg:grid-cols-[1fr_minmax(0,30rem)] lg:items-center lg:gap-16 lg:pt-28">
            <div className="lg:text-white">
              <p className="inline-flex items-center gap-2 rounded-full bg-tint-marigold px-3 py-1 text-base font-bold text-foreground">
                <span aria-hidden className="size-2 rounded-full bg-accent motion-safe:animate-pulse" />
                Now building our first team
              </p>
              <h1 className="mt-5 text-[2.6rem] leading-[1.05] sm:text-6xl">Caring is your gift. Get paid fairly for it.</h1>
              <p className="mt-5 max-w-[44ch] text-xl lg:text-white/90">
                Loving Keepers connects families in Nigeria with trusted caregivers. Join the waitlist and be among the first we invite to
                apply.
              </p>
              <CheckList
                tone="inherit"
                className="mt-6 text-lg"
                items={["Free to join, free to apply", "Choose your own hours and areas", "Paid to your bank after every visit"]}
              />
              <a
                href="#form"
                className="mt-7 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-lg font-bold text-white hover:bg-accent-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto lg:hidden"
              >
                Join the waitlist
              </a>
              <div className="relative mt-8 aspect-[4/3] overflow-hidden rounded-2xl lg:hidden">
                <Image src={portrait} alt="" fill sizes="100vw" placeholder="blur" className="object-cover object-[50%_30%]" />
              </div>
            </div>
            <div id="form" className="scroll-mt-6 rounded-3xl bg-surface p-6 shadow-[0_2px_6px_rgb(31_38_41/0.06),0_24px_60px_rgb(31_38_41/0.16)] sm:p-8">
              <WaitlistForm services={(rates?.services ?? []).map((s) => ({ code: s.code, name: s.name }))} />
            </div>
          </div>
        </section>

        <Section>
          <H2>Why caregivers choose Loving Keepers</H2>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {perks.map((p, i) => (
              <li key={p.title} className="rounded-2xl bg-surface p-6 ring-1 ring-line">
                <span className={`inline-flex size-12 items-center justify-center rounded-xl ${TINTS[i]}`}>
                  <p.icon aria-hidden className="size-6" />
                </span>
                <h3 className="mt-5 text-xl">{p.title}</h3>
                <p className="mt-2 text-muted-foreground">{p.body}</p>
              </li>
            ))}
          </ul>
          {dayPay && (
            <p className="mt-8 max-w-[60ch] text-lg">
              Caregivers earn <strong>{formatNaira(dayPay)} for a day of care</strong>
              {topMonthly ? (
                <>
                  {" "}
                  and up to <strong>{formatNaira(topMonthly)} a month</strong>
                </>
              ) : null}
              , depending on the booking.{" "}
              <Link href="/for-caregivers#pay" className="underline underline-offset-4">
                See pay for every booking
              </Link>
              .
            </p>
          )}
        </Section>

        <Section className="bg-surface">
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <H2>Who we&apos;re looking for</H2>
              <p className="mt-4 text-lg text-muted-foreground">Kind, reliable people with experience caring for others, at home or at work.</p>
              {rates?.services.length ? (
                <ul className="mt-6 flex flex-wrap gap-2">
                  {rates.services.map((s) => (
                    <li key={s.code} className="rounded-full bg-mist px-4 py-2 font-semibold">
                      {s.name}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div>
              <H2>You&apos;ll need</H2>
              <CheckList
                className="mt-6 text-lg"
                items={[
                  "To be 18 or older",
                  "A government ID",
                  "Two people who can give you a reference",
                  "A smartphone, to check in and out of visits",
                  "A bank account in your own name",
                ]}
              />
            </div>
          </div>
        </Section>

        <Section>
          <H2>What happens next</H2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl bg-surface p-6 ring-1 ring-line">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-accent font-heading text-lg font-extrabold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-xl">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section className="bg-surface">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
            <H2>Questions caregivers ask</H2>
            <QuestionList items={caregiverQuestions(rates)} />
          </div>
        </Section>

        <section className="bg-accent text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-3xl sm:text-4xl">Be one of our first caregivers</h2>
              <p className="mt-3 text-lg text-white/90">It takes two minutes. We never charge you to join or apply.</p>
            </div>
            <a
              href="#form"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-7 text-lg font-bold text-foreground hover:bg-mist focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Join the waitlist
            </a>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-base text-muted-foreground sm:px-8">
        <span>© {new Date().getFullYear()} Loving Keepers</span>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5">
          <Link href="/" className="underline-offset-4 hover:underline">
            Home
          </Link>
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="underline-offset-4 hover:underline">
            Terms
          </Link>
        </nav>
      </footer>
    </>
  )
}

const TINTS = ["bg-tint-marigold", "bg-tint-sky", "bg-tint-lilac", "bg-tint-coral"]
