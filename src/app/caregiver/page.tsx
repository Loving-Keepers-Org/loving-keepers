import type { Metadata } from "next"
import Link from "next/link"
import { CalendarCheck, CalendarDays, Check, ChevronRight, ClipboardList, Clock, FileCheck, IdCard, Inbox, MapPin, UserRound, Wallet, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { FormMessage } from "@/components/ui/field"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { STEPS, stepHref, stepIsDone } from "@/lib/caregiver/steps"
import { diditConfigured, MAX_ID_CHECK_ATTEMPTS } from "@/lib/didit/client"
import { IdCheckButton } from "@/components/caregiver/id-check"
import { Band, FloatCard, Lift, Shortcuts } from "@/components/portal/band"
import { buttonVariants } from "@/components/ui/button"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Your caregiver dashboard | Loving Keepers" }

const STATUS_TEXT: Record<string, string> = {
  applied: "Our team will review your application and contact you.",
  checks: "Our team is checking your ID, address and references.",
  interview: "Our team will contact you to arrange your interview and practical assessment.",
  suspended: "Your account is on hold while our team reviews it. We will contact you.",
  rejected: "Your application was not successful this time. Contact us if you have questions.",
}

const SERVICE_STATUS = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" } as const

const textLink = "inline-flex min-h-11 items-center underline underline-offset-4"

const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeZone: "Africa/Lagos" }).format(new Date(d))

/** The online NIN check, while the application is with the admins. Null when there is nothing to show. */
async function IdCheckPanel({ returned }: { returned: boolean }) {
  const { caregiver, supabase } = await getMyCaregiver()
  if (!diditConfigured() || !["applied", "checks"].includes(caregiver.status)) return null
  const { data } = await supabase
    .from("id_verifications")
    .select("status")
    .eq("caregiver_id", caregiver.id)
    .order("created_at", { ascending: false })
  const sessions = data ?? []
  const latest = sessions[0]?.status
  const privacy = (
    <p className="mt-3 text-muted-foreground">
      You enter your NIN on the page of Didit, our verification provider, who checks it with NIMC. We are told only whether it
      matched. We do not keep your NIN.
    </p>
  )

  if (sessions.some((s) => s.status === "Approved")) {
    return (
      <Panel title="Your NIN check">
        <p>Your NIN has been checked. Thank you.</p>
      </Panel>
    )
  }
  if (latest === "In Review") {
    return (
      <Panel title="Your NIN check">
        <p>Your NIN check is being reviewed. Our team will contact you if we need anything.</p>
      </Panel>
    )
  }
  if (latest === "Declined" && sessions.length >= MAX_ID_CHECK_ATTEMPTS) {
    return (
      <Panel title="Your NIN check">
        <p>The online check did not work for you. Our team will contact you to check your ID another way.</p>
      </Panel>
    )
  }
  if (returned && latest && latest !== "Declined") {
    return (
      <Panel title="Your NIN check">
        <p>Thank you. We are waiting for the result, which usually takes a few minutes. Refresh this page to see it.</p>
        {latest === "Not Started" || latest === "In Progress" ? (
          <div className="mt-4">
            <IdCheckButton label="I did not finish: carry on" />
          </div>
        ) : null}
      </Panel>
    )
  }
  return (
    <Panel title="Check your NIN">
      {latest === "Declined" ? (
        <p>
          Your NIN did not match the NIMC record. Check you typed it correctly, and that your name and date of birth are
          written the same way as on your NIN slip, then try again.
        </p>
      ) : (
        <p>Help us check your identity faster: confirm your National Identification Number (NIN). It takes about 2 minutes.</p>
      )}
      {privacy}
      <div className="mt-5">
        <IdCheckButton label={latest === "Declined" ? "Try again" : latest ? "Carry on with my NIN check" : "Check my NIN"} />
      </div>
    </Panel>
  )
}

/** The caregiver's booked interview, if there is one coming up. */
async function InterviewPanel() {
  const { caregiver, supabase } = await getMyCaregiver()
  if (!["applied", "checks", "interview"].includes(caregiver.status)) return null
  const { data: iv } = await supabase
    .from("caregiver_interviews")
    .select("starts_at, mode, place, details")
    .eq("caregiver_id", caregiver.id)
    .eq("status", "scheduled")
    .gte("starts_at", new Date(Date.now() - 2 * 3_600_000).toISOString())
    .maybeSingle()
  if (!iv) return null
  const when = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).format(new Date(iv.starts_at))
  const video = iv.mode === "video"
  return (
    <Panel title="Your interview">
      <p className="flex items-start gap-2 text-lg font-bold">
        <CalendarCheck aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
        {when}
      </p>
      <p className="mt-1 text-muted-foreground">Your interview and a short practical assessment. It takes about an hour.</p>
      <p className="mt-3 flex items-start gap-2">
        <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
        {video ? (
          <span>
            Video call:{" "}
            <a href={iv.place} target="_blank" rel="noopener noreferrer" className="font-bold break-all underline underline-offset-4">
              join here at the time
            </a>
            . Use a phone or laptop with a camera, and keep your ID close.
          </span>
        ) : (
          <span>{iv.place}</span>
        )}
      </p>
      {iv.details && <p className="mt-3 whitespace-pre-line">{iv.details}</p>}
      <p className="mt-3 text-muted-foreground">
        Can&apos;t make it?{" "}
        <Link href="/contact" className={textLink}>
          Contact us
        </Link>{" "}
        as soon as you can.
      </p>
    </Panel>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
      <h2 className="mb-3 text-xl">{title}</h2>
      {children}
    </section>
  )
}

const TRACK = [
  { key: "applied", label: "Application sent" },
  { key: "checks", label: "ID and reference checks" },
  { key: "interview", label: "Interview and assessment" },
  { key: "approved", label: "Approved" },
] as const

const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" })
const longDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" })
const monthKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" })
const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", month: "long" })

// What each application step asks for, for the checklist.
const STEP_INFO: Record<string, { icon: LucideIcon; text: string }> = {
  about: { icon: UserRound, text: "Your photo, where you live, languages and experience." },
  services: { icon: ClipboardList, text: "The care you offer and how far you can travel." },
  availability: { icon: CalendarDays, text: "The days and times you can take visits." },
  documents: { icon: IdCard, text: "Your ID, certificates, two references and consent to checks." },
}

function StatusPill({ tone, children }: { tone: "ok" | "wait" | "bad"; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold", tone === "ok" ? "bg-[#7fd1c7] text-sidebar" : tone === "bad" ? "bg-tint-coral text-foreground" : "bg-tint-marigold text-foreground")}>{children}</span>
}

export default async function CaregiverHome({ searchParams }: { searchParams: Promise<{ sent?: string; id_check?: string }> }) {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const { sent, id_check } = await searchParams
  const firstName = session.profile.full_name.split(" ")[0]

  // Not sent yet: a checklist, with the next step on top.
  if (!caregiver.application_submitted_at) {
    const missing = await getMissing()
    const steps = STEPS.filter((s) => s.slug !== "review")
    const done = steps.filter((s) => stepIsDone(s.slug, missing)).length
    const pct = Math.round((done / steps.length) * 100)
    const up = steps.find((s) => !stepIsDone(s.slug, missing))
    return (
      <>
        <Band eyebrow="Become a Loving Keeper" title={done === 0 ? `Welcome, ${firstName}` : done === steps.length ? `Ready to send, ${firstName}` : `You are ${pct}% there, ${firstName}`}>
          <div className="mt-4 flex items-center gap-3">
            <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-white/15 sm:max-w-md">
              <div className="h-full rounded-full bg-[#7fd1c7] transition-[width]" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-base font-bold whitespace-nowrap text-white/85">
              {done} of {steps.length} done
            </span>
          </div>
        </Band>
        <Lift>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-6">
              <FloatCard>
                <p className="text-sm font-bold tracking-[0.12em] text-muted-foreground uppercase">{up ? "Up next" : "All steps done"}</p>
                <h2 className="mt-2 text-2xl">{up ? up.title : "Check your answers and send"}</h2>
                <p className="mt-1 text-muted-foreground">{up ? STEP_INFO[up.slug]?.text : "Read through your application, then send it to our team."} Your answers are saved as you go.</p>
                <Link href={up ? stepHref(up.slug) : stepHref("review")} className={cn(buttonVariants(), "mt-4 w-full sm:w-auto")}>
                  {done === 0 ? "Start my application" : up ? "Continue" : "Check and send"}
                  <ChevronRight aria-hidden />
                </Link>
              </FloatCard>

              <section aria-labelledby="checklist-h">
                <h2 id="checklist-h" className="mb-3 text-xl">
                  Your checklist
                </h2>
                <ol className="flex flex-col gap-2">
                  {[...steps, STEPS.find((s) => s.slug === "review")!].map((s) => {
                    const ok = s.slug !== "review" && stepIsDone(s.slug, missing)
                    const now = up ? s.slug === up.slug : s.slug === "review"
                    const Icon = STEP_INFO[s.slug]?.icon ?? FileCheck
                    return (
                      <li key={s.slug}>
                        <Link href={stepHref(s.slug)} className={cn("flex items-center gap-3 rounded-2xl p-3 ring-1 sm:p-4", now ? "bg-surface ring-2 ring-accent" : "bg-card ring-line hover:ring-foreground")}>
                          <span aria-hidden className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-full", ok ? "bg-accent text-white" : now ? "bg-tint-sky" : "bg-mist text-muted-foreground")}>
                            {ok ? <Check className="size-5" /> : <Icon className="size-5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block font-bold", ok && "text-muted-foreground line-through")}>{s.title}</span>
                            {!ok && STEP_INFO[s.slug] && <span className="block text-base text-muted-foreground">{STEP_INFO[s.slug].text}</span>}
                            <span className="sr-only">{ok ? "(done)" : now ? "(next)" : "(to do)"}</span>
                          </span>
                          {!ok && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              </section>
            </div>

            <aside className="flex min-w-0 flex-col gap-6">
              <FloatCard className="max-lg:shadow-none">
                <h2 className="text-xl">After you send it</h2>
                <ol className="mt-3 flex flex-col gap-3">
                  {TRACK.map((t, i) => (
                    <li key={t.key} className="flex items-start gap-3">
                      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mist text-sm font-bold">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{t.label}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-base text-muted-foreground">It takes about 15 minutes in all. You can stop and come back at any time.</p>
              </FloatCard>
            </aside>
          </div>
        </Lift>
      </>
    )
  }

  const approved = caregiver.status === "approved"
  const now = new Date()
  const [{ data: services }, { data: offers }, { data: shifts }, { data: pay }, { data: reviews }] = await Promise.all([
    supabase.from("caregiver_services").select("service_code, status, services(name)").eq("caregiver_id", caregiver.id),
    approved ? supabase.rpc("my_offers") : Promise.resolve({ data: null }),
    approved
      ? supabase.rpc("my_shifts", { p_from: new Date(now.getTime() - 12 * 3600_000).toISOString(), p_to: new Date(now.getTime() + 30 * 86400_000).toISOString() })
      : Promise.resolve({ data: null }),
    approved
      ? supabase.from("bookings").select("payouts(status, amount_kobo, released_kobo, released_at)").eq("caregiver_id", caregiver.id).neq("status", "awaiting_payment").limit(300)
      : Promise.resolve({ data: null }),
    approved ? supabase.rpc("my_reviews") : Promise.resolve({ data: null }),
  ])
  const newOffers = (offers ?? []).filter((o) => o.status === "sent").sort((a, b) => a.start_at.localeCompare(b.start_at))
  const today = dayKey.format(now)
  const upcoming = (shifts ?? []).filter((x) => !x.check_out_at && new Date(x.slot_end) > now).sort((a, b) => a.slot_start.localeCompare(b.slot_start))
  const todays = upcoming.filter((x) => dayKey.format(new Date(x.slot_start)) === today)
  const next = upcoming[0]
  const payouts = (pay ?? []).flatMap((b) => (b.payouts ? [b.payouts] : []))
  const thisMonth = monthKey.format(now)
  const paidThisMonth = payouts.reduce((t, p) => (p.released_at && monthKey.format(new Date(p.released_at)) === thisMonth ? t + p.released_kobo : t), 0)
  const owed = payouts.reduce((t, p) => (p.status !== "released" && p.status !== "failed" ? t + p.amount_kobo - p.released_kobo : t), 0)
  const rated = reviews ?? []
  const avg = rated.length ? (rated.reduce((t, r) => t + r.rating, 0) / rated.length).toFixed(1) : null
  const nextAction = !approved
    ? null
    : !caregiver.agreement_accepted_at
      ? { href: "/caregiver/agreement", label: "Read and accept the agreement", title: "Accept your provider agreement", text: "You are approved. Next, accept the provider agreement, then add the bank account we pay you into." }
      : !(caregiver.paystack_subaccount_code || caregiver.paystack_recipient_code)
        ? { href: "/caregiver/payouts", label: "Add my bank account", title: "Add your bank account", text: "Add the bank account we pay you into. Then you are ready for offers." }
        : null
  const at = TRACK.findIndex((t) => t.key === caregiver.status)
  const status = approved
    ? { tone: "ok" as const, text: nextAction ? "Approved: one more step" : "Ready for offers" }
    : caregiver.status === "suspended"
      ? { tone: "bad" as const, text: "On hold" }
      : caregiver.status === "rejected"
        ? { tone: "bad" as const, text: "Not successful" }
        : { tone: "wait" as const, text: "Application in review" }

  return (
    <>
      {approved ? (
        <Band eyebrow={`Paid to you in ${monthName.format(now)}`} title={formatNaira(paidThisMonth)}>
          <p className="mt-1 text-white/80">
            {formatNaira(owed)} on its way{avg ? ` · rated ${avg} by ${rated.length} ${rated.length === 1 ? "family" : "families"}` : ""}
          </p>
          <div className="mt-3">
            <StatusPill tone={status.tone}>{status.text}</StatusPill>
          </div>
        </Band>
      ) : (
        <Band eyebrow={longDay.format(now)} title={`Hello, ${firstName}`}>
          <div className="mt-3">
            <StatusPill tone={status.tone}>{status.text}</StatusPill>
          </div>
        </Band>
      )}

      <Lift>
        {sent && <FormMessage tone="info">Your application has been sent. We will contact you about the next steps.</FormMessage>}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-6">
            {nextAction ? (
              <FloatCard>
                <p className="text-sm font-bold tracking-[0.12em] text-destructive uppercase">Next step</p>
                <h2 className="mt-2 text-2xl">{nextAction.title}</h2>
                <p className="mt-1 text-muted-foreground">{nextAction.text}</p>
                <Link href={nextAction.href} className={cn(buttonVariants(), "mt-4 w-full sm:w-auto")}>
                  {nextAction.label}
                  <ChevronRight aria-hidden />
                </Link>
              </FloatCard>
            ) : approved ? (
              <FloatCard>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold tracking-[0.12em] text-muted-foreground uppercase">
                    {next ? (dayKey.format(new Date(next.slot_start)) === today ? `Today · ${time.format(new Date(next.slot_start))}` : "Next visit") : "Your next visit"}
                  </p>
                  {todays.length > 1 && <span className="rounded-full bg-tint-sky px-2.5 py-0.5 text-sm font-bold">{todays.length} visits today</span>}
                </div>
                {next ? (
                  <>
                    <h2 className="mt-2 text-2xl">
                      {next.service_name} for {next.recipient_first_name}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                      <span>
                        {dayKey.format(new Date(next.slot_start)) === today ? "Today" : longDay.format(new Date(next.slot_start))}, {time.format(new Date(next.slot_start))} to {time.format(new Date(next.slot_end))}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden className="size-4" />
                        {next.area_name}
                      </span>
                    </p>
                    <Link href="/caregiver/today" className={cn(buttonVariants(), "mt-4 w-full sm:w-auto")}>
                      {dayKey.format(new Date(next.slot_start)) === today ? "Open today's visit" : "See your visits"}
                      <ChevronRight aria-hidden />
                    </Link>
                  </>
                ) : (
                  <>
                    <h2 className="mt-2 text-2xl">No visits booked yet</h2>
                    <p className="mt-1 text-muted-foreground">Keep your working times up to date and answer offers quickly.</p>
                  </>
                )}
              </FloatCard>
            ) : (
              <FloatCard>
                <h2 className="text-xl">Where your application is</h2>
                <p className="mt-1 text-muted-foreground">Sent on {fmtDate(caregiver.application_submitted_at)}.</p>
                {at >= 0 ? (
                  <ol className="mt-4 flex flex-col">
                    {TRACK.map((t, i) => {
                      const state = i < at ? "done" : i === at ? "now" : "later"
                      return (
                        <li key={t.key} className="relative flex gap-3 pb-5 last:pb-0">
                          {i < TRACK.length - 1 && <span aria-hidden className={`absolute top-8 left-4 h-[calc(100%-2rem)] w-0.5 ${i < at ? "bg-accent" : "bg-line"}`} />}
                          <span aria-hidden className={`relative flex size-8 shrink-0 items-center justify-center rounded-full ${state === "done" ? "bg-accent text-white" : state === "now" ? "bg-tint-sky ring-2 ring-accent" : "border border-input bg-surface"}`}>
                            {state === "done" ? <Check className="size-4" /> : i + 1}
                          </span>
                          <span className="pt-1">
                            <span className={state === "now" ? "font-bold" : state === "later" ? "text-muted-foreground" : ""}>{t.label}</span>
                            <span className="sr-only">{state === "done" ? " (done)" : state === "now" ? " (now)" : ""}</span>
                            {state === "now" && <span className="mt-0.5 block text-base text-muted-foreground">{STATUS_TEXT[t.key]}</span>}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <p className="mt-3">{STATUS_TEXT[caregiver.status]}</p>
                )}
              </FloatCard>
            )}

            {approved && (
              <Shortcuts
                items={[
                  { href: "/caregiver/offers", label: "Offers", icon: Inbox, badge: newOffers.length },
                  { href: "/caregiver/today", label: "Today", icon: Clock },
                  { href: "/caregiver/availability", label: "My week", icon: CalendarDays },
                  { href: "/caregiver/earnings", label: "Earnings", icon: Wallet },
                ]}
              />
            )}

            <IdCheckPanel returned={id_check === "done"} />
            <InterviewPanel />

            {approved && (
              <section aria-labelledby="offers-h">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 id="offers-h" className="text-xl">
                    New offers
                  </h2>
                  <Link href="/caregiver/offers" className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
                    See all
                  </Link>
                </div>
                {newOffers.length ? (
                  <ul className="flex flex-col gap-2">
                    {newOffers.slice(0, 3).map((o) => (
                      <li key={o.offer_id}>
                        <Link href="/caregiver/offers" className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line hover:ring-accent sm:p-4">
                          <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-tint-marigold">
                            <CalendarCheck className="size-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold">{o.service_name}</span>
                            <span className="block text-base text-muted-foreground">
                              {longDay.format(new Date(o.start_at))} · {o.visits > 1 ? `${o.visits} visits` : `${o.hours_per_visit} hours`} · {o.area_name}
                            </span>
                          </span>
                          <span className="font-bold whitespace-nowrap tabular-nums">{formatNaira(o.pay_kobo)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-2xl bg-card p-4 text-muted-foreground ring-1 ring-line">No new offers. When a family chooses you, the offer appears here and we send you a message.</p>
                )}
              </section>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="services-h" className="flex flex-col rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
              <h2 id="services-h" className="text-xl">
                Your services
              </h2>
              <ul className="mt-3 flex flex-1 flex-col divide-y divide-line">
                {(services ?? []).map((x) => (
                  <li key={x.service_code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>{(x.services as { name: string } | null)?.name ?? x.service_code}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap ${x.status === "approved" ? "bg-tint-sky" : x.status === "rejected" ? "bg-tint-coral" : "bg-tint-marigold"}`}>{SERVICE_STATUS[x.status]}</span>
                  </li>
                ))}
              </ul>
              <Link href={stepHref("services")} className={`${textLink} mt-2`}>
                Offer another service
              </Link>
            </section>
            <section aria-labelledby="more-h" className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
              <h2 id="more-h" className="text-xl">
                Your account
              </h2>
              <ul className="mt-3 flex flex-col divide-y divide-line">
                {[
                  { href: "/caregiver/availability", label: "Working times and days off", hint: "So we only offer you shifts you can take" },
                  { href: stepHref("documents"), label: "Documents", hint: "See or add your documents" },
                  ...(approved ? [{ href: "/caregiver/payouts", label: "Bank account", hint: "Where we send your pay" }] : []),
                  ...(approved && caregiver.agreement_accepted_at ? [{ href: "/caregiver/agreement", label: "Provider agreement", hint: "The agreement you accepted" }] : []),
                ].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:text-accent">
                      <span>
                        <span className="block font-bold">{l.label}</span>
                        <span className="block text-base text-muted-foreground">{l.hint}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </Lift>
    </>
  )
}
