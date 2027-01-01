import type { Metadata } from "next"
import Link from "next/link"
import { CalendarPlus, Check, ChevronRight, ClipboardList, Receipt, Sparkles, UserPlus } from "lucide-react"
import { cn } from "cn"
import { Card } from "@/components/family/page-ui"
import { CareList, StagePill } from "@/components/family/care-list"
import { Band, FloatCard, Lift, Shortcuts } from "@/components/portal/band"
import { buttonVariants } from "@/components/ui/button"
import { getFamily, getRecipients } from "@/lib/family/data"
import { NEEDS_YOU, activeRows, getCare } from "@/lib/family/care"
import { STAGE_NEXT, type Stage } from "@/lib/family/stage"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = {
  title: "Your dashboard | Loving Keepers",
}

const today = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" }).format(new Date())
const monthStart = () => {
  const m = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).format(new Date())
  return `${m}-01T00:00:00+01:00`
}

export default async function AccountHome() {
  const { profile, supabase } = await getFamily()
  const [recipients, { rows, shared, quotes }, { data: paidRows }] = await Promise.all([
    getRecipients(),
    getCare(),
    supabase.from("payments").select("amount_kobo").eq("payer_profile_id", profile.id).in("status", ["paid", "partially_refunded"]).gte("paid_at", monthStart()),
  ])
  const firstName = profile.full_name.split(" ")[0]
  const canRequest = recipients.some((r) => r.consent_recorded_at) || shared.some((c) => c.accepted_at && c.can_manage_bookings)
  const active = activeRows(rows)
  const needsYou = rows.filter((r) => NEEDS_YOU.includes(r.stage))
  const act = needsYou[0]
  const soon = active.find((x) => (x.stage === "confirmed" || x.stage === "in_progress") && new Date(x.startAt) > new Date(Date.now() - 86_400_000))
  const noConsent = recipients.find((r) => !r.consent_recorded_at)
  const people = recipients.length + shared.length
  const isNew = rows.length === 0
  const paidThisMonth = (paidRows ?? []).reduce((t, p) => t + p.amount_kobo, 0)
  const waiting = needsYou.length + quotes.length

  // The one thing that matters most right now, on the card laid over the band.
  const next: { eyebrow: string; title: string; text: string; href: string; cta: string; stage?: Stage } = quotes[0]
    ? { eyebrow: "Needs you", title: quotes.length > 1 ? `${quotes.length} quotes to answer` : "Your quote is ready", text: `${quotes[0].title}: ${formatNaira(quotes[0].price_kobo)}. Open until ${lagosDate(`${quotes[0].expires_on}T12:00:00+01:00`)}.`, href: quotes.length > 1 ? "/account/bookings" : `/account/quotes/${quotes[0].id}`, cta: quotes.length > 1 ? "See your quotes" : "See the quote" }
    : act
      ? {
          eyebrow: "Needs you",
          title: act.stage === "choose" ? "Choose your caregiver" : act.stage === "awaiting_payment" ? "Pay to confirm your booking" : "We have a question for you",
          text: `${act.service} for ${act.who}, from ${lagosDateTime(act.startAt)}. ${STAGE_NEXT[act.stage]}`,
          href: act.href,
          cta: act.stage === "choose" ? "See your caregivers" : act.stage === "awaiting_payment" ? "Pay now" : "Answer the question",
          stage: act.stage,
        }
      : people === 0
        ? { eyebrow: "Get started", title: "Add the person who needs care", text: "It can be you or someone you look after. Add their details, an emergency contact and their consent, then request care in a few minutes.", href: "/account/people/new", cta: "Add someone" }
        : noConsent && !canRequest
          ? { eyebrow: "Needs you", title: `Record consent for ${noConsent.name}`, text: "We need their consent before a caregiver can visit.", href: `/account/people/${noConsent.id}#consent`, cta: "Record consent" }
          : soon
            ? { eyebrow: soon.stage === "in_progress" ? "Happening now" : "Next visit", title: lagosDateTime(soon.startAt), text: `${soon.service} for ${soon.who}${soon.hours ? ` · ${soon.hours} ${soon.hours === 1 ? "hour" : "hours"}` : ""}.`, href: soon.href, cta: "See the booking", stage: soon.stage }
            : { eyebrow: isNew ? "Ready when you are" : "Nothing booked", title: "Request care", text: "Tell us who it is for and when. You choose from checked caregivers who are free at your times.", href: "/account/requests/new", cta: "Request care" }

  const steps = [
    { done: people > 0, label: "Add the person who needs care", text: "You, or someone you look after.", href: "/account/people/new" },
    { done: canRequest, label: "Record their consent", text: "Needed before a caregiver can visit.", href: noConsent ? `/account/people/${noConsent.id}#consent` : "/account/people" },
    { done: !isNew, label: "Send your first request", text: "Choose the care, the days and the times.", href: "/account/requests/new" },
  ]

  return (
    <>
      <Band eyebrow={today()} title={`Hello, ${firstName}`} />
      <Lift>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <FloatCard>
              <div className="flex items-center justify-between gap-3">
                <p className={cn("text-sm font-bold tracking-[0.12em] uppercase", next.eyebrow === "Needs you" ? "text-destructive" : "text-muted-foreground")}>{next.eyebrow}</p>
                {next.stage && <StagePill stage={next.stage} />}
              </div>
              <h2 className="mt-2 text-2xl">{next.title}</h2>
              <p className="mt-1 max-w-prose text-muted-foreground">{next.text}</p>
              <Link href={next.href} className={cn(buttonVariants(), "mt-4 w-full sm:w-auto")}>
                {next.cta}
                <ChevronRight aria-hidden />
              </Link>
            </FloatCard>

            <Shortcuts
              items={[
                { href: "/account/requests/new", label: "Request", icon: CalendarPlus },
                { href: "/account/people/new", label: "Add person", icon: UserPlus },
                { href: "/account/bookings", label: "Bookings", icon: ClipboardList, badge: waiting },
                { href: "/account/payments", label: "Receipts", icon: Receipt },
              ]}
            />

            {isNew ? (
              <Card title="Get started" icon={Sparkles}>
                <ol className="flex flex-col gap-2">
                  {steps.map((s, i) => (
                    <li key={s.label}>
                      <Link href={s.href} className={cn("flex items-center gap-3 rounded-2xl p-3 ring-1", s.done ? "bg-mist ring-transparent" : "bg-surface ring-line hover:ring-accent")}>
                        <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-full font-bold", s.done ? "bg-accent text-white" : "bg-tint-sky")}>
                          {s.done ? <Check className="size-5" /> : i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block font-bold", s.done && "text-muted-foreground line-through")}>
                            {s.done && <span className="sr-only">Done: </span>}
                            {s.label}
                          </span>
                          {!s.done && <span className="block text-base text-muted-foreground">{s.text}</span>}
                        </span>
                        {!s.done && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
                      </Link>
                    </li>
                  ))}
                </ol>
              </Card>
            ) : (
              <section aria-labelledby="soon-h">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 id="soon-h" className="text-xl">
                    Coming up
                  </h2>
                  <Link href="/account/bookings" className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
                    See all
                  </Link>
                </div>
                <div className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
                  {active.length ? <CareList rows={active.slice(0, 4)} /> : <p className="text-muted-foreground">Nothing coming up. Your past bookings are under Bookings.</p>}
                </div>
              </section>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-6">
            <FloatCard className="max-lg:shadow-none">
              <h2 className="text-sm font-bold tracking-[0.12em] text-muted-foreground uppercase">This month</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-base text-muted-foreground">Active bookings</dt>
                  <dd className="text-2xl font-bold tabular-nums">{active.length}</dd>
                </div>
                <div>
                  <dt className="text-base text-muted-foreground">Paid</dt>
                  <dd className="text-2xl font-bold tabular-nums">{formatNaira(paidThisMonth)}</dd>
                </div>
              </dl>
            </FloatCard>

            <section aria-labelledby="people-h">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 id="people-h" className="text-xl">
                  People
                </h2>
                <Link href="/account/people" className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
                  Manage
                </Link>
              </div>
              <ul className="flex flex-wrap gap-4">
                {recipients.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <Link href={`/account/people/${r.id}`} className="group flex w-16 flex-col items-center gap-1.5 text-center">
                      <span aria-hidden className="relative inline-flex size-14 items-center justify-center rounded-full bg-tint-lilac text-lg font-bold ring-2 ring-transparent group-hover:ring-accent">
                        {initials(r.name)}
                        {!r.consent_recorded_at && <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-[#d99a2b] ring-2 ring-bg" />}
                      </span>
                      <span className="w-full truncate text-sm font-bold">{r.name.split(" ")[0]}</span>
                      {!r.consent_recorded_at && <span className="sr-only">Consent needed</span>}
                    </Link>
                  </li>
                ))}
                {shared.slice(0, 3).map((c) => (
                  <li key={c.id} className="flex w-16 flex-col items-center gap-1.5 text-center">
                    <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky text-lg font-bold">
                      {initials(c.recipient_name)}
                    </span>
                    <span className="w-full truncate text-sm font-bold">{c.recipient_name.split(" ")[0]}</span>
                  </li>
                ))}
                <li>
                  <Link href="/account/people/new" className="group flex w-16 flex-col items-center gap-1.5 text-center">
                    <span className="inline-flex size-14 items-center justify-center rounded-full border-2 border-dashed border-line text-muted-foreground group-hover:border-accent group-hover:text-accent">
                      <UserPlus aria-hidden className="size-5" />
                    </span>
                    <span className="text-sm text-muted-foreground">Add</span>
                  </Link>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </Lift>
    </>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("")
}
