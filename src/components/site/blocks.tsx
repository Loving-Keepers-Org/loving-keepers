import Link from "next/link"
import { Check } from "lucide-react"
import { cn } from "cn"
import { formatNaira } from "@/lib/money"
import { PACKAGE_KINDS, PACKAGE_KIND_LABEL } from "@/lib/packages"
import { percent, rateCardLayout, type CancellationRule, type PublicRates } from "@/lib/public/rates"
import { CARE_PACKAGE_DETAIL, SERVICE_GROUPS, serviceHref } from "@/content/services"
import { ChildIcon, HomeHelpIcon, OlderParentIcon } from "@/components/brand/care-icons"
import { primaryButton, secondaryButton } from "./site-header"
import { BOOK_CARE_HREF } from "./links"

// Shared building blocks for the public pages.

export function Section({
  id,
  className,
  children,
}: {
  id?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className={cn("scroll-mt-4", className)}>
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">{children}</div>
    </section>
  )
}

/** Top of each inner page: the page's h1 and a short summary, on mist. */
export function PageIntro({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="bg-mist">
      <div
        className={cn(
          "mx-auto grid max-w-6xl gap-10 px-5 pt-12 pb-14 sm:pt-16 sm:pb-16",
          aside && "items-center lg:grid-cols-[1.2fr_1fr]",
        )}
      >
        <div>
          <h1 className="max-w-[18ch] text-[2.5rem] leading-[1.08] sm:text-6xl">{title}</h1>
          <div className="mt-6 flex max-w-[56ch] flex-col gap-4 text-xl">{children}</div>
        </div>
        {aside}
      </div>
    </section>
  )
}

export { NON_CLINICAL_NOTICE, NonClinicalNotice } from "./non-clinical-notice"

export function H2({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cn("text-3xl sm:text-4xl lg:text-5xl", className)}>{children}</h2>
}

export function CheckList({ items, tone = "accent", className }: { items: React.ReactNode[]; tone?: "accent" | "inherit"; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {items.map((c, i) => (
        <li key={i} className="flex gap-3">
          <Check aria-hidden className={cn("mt-1 size-5 shrink-0", tone === "accent" && "text-text-muted")} />
          <span>{c}</span>
        </li>
      ))}
    </ul>
  )
}

export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4 hover:text-text-muted">
      {children}
    </Link>
  )
}

/** The closing band on every page: one clear next step. */
export function CallToAction({
  title,
  body,
  href = BOOK_CARE_HREF,
  label = "Book care",
  secondary,
}: {
  title: string
  body: string
  href?: string
  label?: string
  secondary?: { href: string; label: string }
}) {
  return (
    <Section className="bg-mist">
      <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <H2>{title}</H2>
          <p className="mt-2 max-w-[50ch] text-lg">{body}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={href} className={primaryButton}>
            {label}
          </Link>
          {secondary && (
            <Link href={secondary.href} className={secondaryButton}>
              {secondary.label}
            </Link>
          )}
        </div>
      </div>
    </Section>
  )
}

export function PricesUnavailable() {
  return (
    <p className="rounded-xl bg-mist p-6">
      Prices could not be loaded just now. Refresh the page, or create an account to see them when you book.
    </p>
  )
}

/** Services grouped by who the care is for. Prices are by the day, week or month, so they are shown with the packages. */
export function ServiceGroups({ rates, linkToDetail = false }: { rates: PublicRates; linkToDetail?: boolean }) {
  const grouped = SERVICE_GROUPS.map((g) => ({ ...g, items: rates.services.filter((s) => g.codes.includes(s.code)) }))
  const other = rates.services.filter((s) => !SERVICE_GROUPS.some((g) => g.codes.includes(s.code)))
  if (other.length) grouped.push({ title: "Other services", codes: [], items: other })
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {grouped
        .filter((g) => g.items.length)
        .map((g) => (
          <div key={g.title} className="rounded-xl bg-surface p-6 ring-1 ring-line">
            <GroupIcon title={g.title} />
            <h3 className="mt-4 text-xl">{g.title}</h3>
            <ul className="mt-4 flex flex-col gap-6">
              {g.items.map((s) => (
                <li key={s.code}>
                  <p className="flex flex-col">
                    {linkToDetail ? (
                      <Link href={serviceHref(s.code)} className="font-bold underline-offset-4 hover:underline">
                        {s.name}
                      </Link>
                    ) : (
                      <span className="font-bold">{s.name}</span>
                    )}
                  </p>
                  <p className="mt-1 text-muted-foreground">{s.description}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  )
}

// The icon for each service group, matched by who the group is for.
function GroupIcon({ title }: { title: string }) {
  const Icon = /older/i.test(title) ? OlderParentIcon : /child|mother/i.test(title) ? ChildIcon : HomeHelpIcon
  return (
    <span className="inline-flex size-12 items-center justify-center rounded-md bg-mist">
      <Icon className="size-7" />
    </span>
  )
}

/**
 * The rate card: a daily, weekly and monthly price for each standard service, then the services
 * with their own shifts (hospital support), plan by plan.
 */
export function PackagesTable({ rates }: { rates: PublicRates }) {
  const { grid, listed } = rateCardLayout(rates)
  const kinds = PACKAGE_KINDS.filter((k) => grid.some((g) => g.plans[k]))
  return (
    <div className="flex flex-col gap-12">
      {grid.length > 0 && (
        <ul className="flex flex-col sm:hidden">
          {grid.map(({ service, plans }) => (
            <li key={service.code} className="border-b border-border py-4 first:border-t-2 first:border-t-foreground">
              <p className="font-bold">{service.name}</p>
              {service.needsReview && <p className="text-base text-muted-foreground">Reviewed with you before matching</p>}
              <dl className="mt-3 grid grid-cols-3 gap-2">
                {kinds.map((k) => (
                  <div key={k}>
                    <dt className="text-base text-muted-foreground">{PACKAGE_KIND_LABEL[k]}</dt>
                    <dd className="font-bold tabular-nums">{plans[k] ? formatNaira(plans[k].priceKobo) : "Ask us"}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {grid.length > 0 && (
        <div className="hidden sm:block">
          <table className="w-full text-left">
            <caption className="sr-only">Daily, weekly and monthly prices for each service</caption>
            <thead>
              <tr className="border-b-2 border-foreground">
                <th scope="col" className="py-3 pr-3 font-bold">
                  Service
                </th>
                {kinds.map((k) => (
                  <th key={k} scope="col" className="py-3 pl-3 text-right font-bold">
                    {PACKAGE_KIND_LABEL[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map(({ service, plans }) => (
                <tr key={service.code} className="border-b border-border">
                  <th scope="row" className="py-4 pr-3 align-top font-normal">
                    {service.name}
                    {service.needsReview && <span className="block text-base text-muted-foreground">Reviewed with you before matching</span>}
                  </th>
                  {kinds.map((k) => (
                    <td key={k} className="py-4 pl-3 text-right align-top font-bold whitespace-nowrap tabular-nums">
                      {plans[k] ? formatNaira(plans[k].priceKobo) : <span className="font-normal text-muted-foreground">Ask us</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {listed.map(({ service, plans }) => (
        <table key={service.code} className="w-full text-left">
          <caption className="mb-2 text-left font-heading text-xl font-extrabold">{service.name}</caption>
          <tbody>
            {plans.map((p) => (
              <tr key={p.code} className="border-b border-border">
                <th scope="row" className="py-3 pr-4 font-normal">
                  {p.name}
                  {p.needsReview && <span className="block text-base text-muted-foreground">Agreed with our team first</span>}
                </th>
                <td className="py-3 text-right align-top font-bold whitespace-nowrap tabular-nums">{formatNaira(p.priceKobo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  )
}

/**
 * The care packages, one card each: the monthly price, what the month includes and a link to book.
 * Renders nothing when there are none.
 */
export function CarePackageCards({ rates }: { rates: PublicRates }) {
  const items = rates.carePackages.flatMap((s) => {
    const plan = rates.packages.find((p) => p.serviceCode === s.code)
    return plan ? [{ service: s, plan }] : []
  })
  if (!items.length) return null
  return (
    <ul className="grid gap-6 md:grid-cols-2">
      {items.map(({ service, plan }) => {
        const detail = CARE_PACKAGE_DETAIL[service.code]
        return (
          <li key={service.code} id={service.code} className="flex min-w-0 scroll-mt-4 flex-col rounded-[20px] bg-surface p-6 ring-1 ring-line sm:p-8">
            <h3 className="text-2xl">{service.name}</h3>
            <p className="mt-2 text-xl font-bold tabular-nums">
              {formatNaira(plan.priceKobo)} <span className="text-base font-normal text-muted-foreground">a month</span>
            </p>
            <p className="mt-3">{detail?.summary ?? service.description}</p>
            <p className="mt-2 text-base text-muted-foreground">
              One caregiver, {plan.days} days a week, {plan.hours} hours a day.
            </p>
            {detail && <CheckList className="mt-5" items={detail.includes} />}
            {detail?.note && <p className="mt-5 text-base text-muted-foreground">{detail.note}</p>}
            <div className="mt-auto pt-6">
              <Link href={`/book?service=${service.code}`} aria-label={`Book ${service.name}`} className={secondaryButton}>
                Book this package
              </Link>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function feeSentence(rates: PublicRates) {
  return `On top of the service price, you pay a payment and protection fee of ${percent(rates.familyFeeBps.local)}, or ${percent(rates.familyFeeBps.international)} for cards issued outside Nigeria.`
}

/** Family cancellation rules from settings, longest notice first. */
export function CancellationList({ rules }: { rules: CancellationRule[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5">
      {rules.map((r, i) => {
        const prev = rules[i - 1]
        const when =
          i === 0
            ? `${r.min_hours_before} hours or more before the start`
            : r.min_hours_before === 0
              ? `Less than ${prev.min_hours_before} hours before, or if nobody is home`
              : `${r.min_hours_before} to ${prev.min_hours_before} hours before`
        return (
          <li key={r.min_hours_before}>
            {when}:{" "}
            {r.caregiver_share_bps === 0
              ? "full refund of the service price"
              : `${percent(r.caregiver_share_bps)} of the service price goes to the caregiver for keeping the time free, and the rest is refunded`}
            .
          </li>
        )
      })}
    </ul>
  )
}

export type QA = { q: string; a: React.ReactNode }

export function QuestionList({ items }: { items: QA[] }) {
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {items.map(({ q, a }) => (
        <details key={q} className="group rounded-md bg-surface ring-1 ring-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md px-5 py-4 font-bold hover:bg-mist [&::-webkit-details-marker]:hidden">
            {q}
            <span aria-hidden className="text-2xl leading-none transition-transform duration-150 group-open:rotate-45">
              +
            </span>
          </summary>
          <div className="px-5 pb-5 text-muted-foreground [&_a]:text-foreground [&_a]:underline">{a}</div>
        </details>
      ))}
    </div>
  )
}
