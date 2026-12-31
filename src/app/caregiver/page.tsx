import type { Metadata } from "next"
import Link from "next/link"
import { Check, ChevronRight } from "lucide-react"
import { Panel } from "@/components/caregiver/wizard-shell"
import { FormMessage } from "@/components/ui/field"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { STEPS, stepHref, stepIsDone } from "@/lib/caregiver/steps"
import { diditConfigured, MAX_ID_CHECK_ATTEMPTS } from "@/lib/didit/client"
import { IdCheckButton } from "@/components/caregiver/id-check"

export const metadata: Metadata = { title: "Your caregiver dashboard | Loving Keepers" }

const STATUS_TEXT: Record<string, string> = {
  applied: "Our team will review your application and contact you.",
  checks: "Our team is checking your ID, address and references.",
  interview: "Our team will contact you to arrange your interview and practical assessment.",
  suspended: "Your account is on hold while our team reviews it. We will contact you.",
  rejected: "Your application was not successful this time. Contact us if you have questions.",
}

const SERVICE_STATUS = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" } as const

const primaryLink =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-accent-hover"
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

const TRACK = [
  { key: "applied", label: "Application sent" },
  { key: "checks", label: "ID and reference checks" },
  { key: "interview", label: "Interview and assessment" },
  { key: "approved", label: "Approved" },
] as const

const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" })
const longDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" })

function Tile({ href, n, label, hot }: { href: string; n: string; label: string; hot?: boolean }) {
  return (
    <Link href={href} className={`flex flex-col gap-1 rounded-2xl bg-card p-4 ring-1 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring sm:p-5 ${hot ? "ring-2 ring-accent" : "ring-line"}`}>
      <span className="text-3xl font-bold tabular-nums">{n}</span>
      <span className="leading-snug text-muted-foreground">{label}</span>
    </Link>
  )
}

export default async function CaregiverHome({ searchParams }: { searchParams: Promise<{ sent?: string; id_check?: string }> }) {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const { sent, id_check } = await searchParams
  const firstName = session.profile.full_name.split(" ")[0]

  // Not sent yet: show progress and where to carry on.
  if (!caregiver.application_submitted_at) {
    const missing = await getMissing()
    const steps = STEPS.filter((s) => s.slug !== "review")
    const started = caregiver.application_step > 1
    const done = steps.filter((s) => stepIsDone(s.slug, missing)).length
    return (
      <>
        <h1 className="text-3xl">{started ? `Welcome back, ${firstName}` : `Welcome, ${firstName}`}</h1>
        <p className="mt-2 text-muted-foreground">Finish your application so our team can review it. It takes about 15 minutes, and your answers are saved as you go.</p>
        <section aria-labelledby="progress-h" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="progress-h" className="text-xl">
              Your application
            </h2>
            <span className="font-bold">
              {done} of {steps.length} done
            </span>
          </div>
          <div aria-hidden className="mt-3 h-2.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round((done / steps.length) * 100)}%` }} />
          </div>
          <ol className="mt-5 flex flex-col gap-1">
            {steps.map((s, i) => {
              const ok = stepIsDone(s.slug, missing)
              return (
                <li key={s.slug}>
                  <Link href={stepHref(s.slug)} className="flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-mist">
                    <span aria-hidden className={"flex size-8 shrink-0 items-center justify-center rounded-full text-base " + (ok ? "bg-accent text-white" : "border border-input")}>
                      {ok ? <Check className="size-4" /> : i + 1}
                    </span>
                    <span className="flex-1">{s.title}</span>
                    <span className={ok ? "text-base text-muted-foreground" : "text-base font-bold"}>{ok ? "Done" : "To do"}</span>
                  </Link>
                </li>
              )
            })}
          </ol>
          <Link href="/caregiver/application" className={`${primaryLink} mt-6 w-full`}>
            {started ? "Carry on with my application" : "Start my application"}
          </Link>
        </section>
      </>
    )
  }

  const approved = caregiver.status === "approved"
  const now = new Date()
  const [{ data: services }, { data: offers }, { data: shifts }] = await Promise.all([
    supabase.from("caregiver_services").select("service_code, status, services(name)").eq("caregiver_id", caregiver.id),
    approved ? supabase.rpc("my_offers") : Promise.resolve({ data: null }),
    approved
      ? supabase.rpc("my_shifts", { p_from: new Date(now.getTime() - 12 * 3600_000).toISOString(), p_to: new Date(now.getTime() + 30 * 86400_000).toISOString() })
      : Promise.resolve({ data: null }),
  ])
  const openOffers = (offers ?? []).filter((o) => o.status === "sent").length
  const today = dayKey.format(now)
  const upcoming = (shifts ?? []).filter((x) => !x.check_out_at && new Date(x.slot_end) > now).sort((a, b) => a.slot_start.localeCompare(b.slot_start))
  const todays = upcoming.filter((x) => dayKey.format(new Date(x.slot_start)) === today)
  const next = upcoming[0]
  const nextAction = !approved
    ? null
    : !caregiver.agreement_accepted_at
      ? { href: "/caregiver/agreement", label: "Read and accept the agreement", text: "You are approved. Next, accept the provider agreement, then add the bank account we pay you into." }
      : !(caregiver.paystack_subaccount_code || caregiver.paystack_recipient_code)
        ? { href: "/caregiver/payouts", label: "Add my bank account", text: "Add the bank account we pay you into. Then you are ready for offers." }
        : null
  const at = TRACK.findIndex((t) => t.key === caregiver.status)

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-muted-foreground">{longDay.format(now)}</p>
          <h1 className="text-3xl">Welcome, {firstName}</h1>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-bold ${approved ? "bg-tint-sky" : caregiver.status === "suspended" || caregiver.status === "rejected" ? "bg-tint-coral" : "bg-tint-marigold"}`}>
          {approved ? (nextAction ? "Approved: one more step" : "Ready for offers") : caregiver.status === "suspended" ? "On hold" : caregiver.status === "rejected" ? "Not successful" : "Application in review"}
        </span>
      </div>
      {sent && (
        <div className="mt-6">
          <FormMessage tone="info">Your application has been sent. We will contact you about the next steps.</FormMessage>
        </div>
      )}

      {nextAction && (
        <section className="mt-6 rounded-2xl bg-accent p-5 text-white sm:p-6">
          <h2 className="text-xl text-white">Next step</h2>
          <p className="mt-1 max-w-prose">{nextAction.text}</p>
          <Link href={nextAction.href} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-5 font-bold text-foreground hover:bg-mist">
            {nextAction.label}
          </Link>
        </section>
      )}

      {approved ? (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 max-sm:[&>:last-child]:col-span-2">
            <Tile href="/caregiver/offers" n={String(openOffers)} label={openOffers === 1 ? "New offer to answer" : "New offers to answer"} hot={openOffers > 0} />
            <Tile href="/caregiver/today" n={String(todays.length)} label={todays.length === 1 ? "Visit today" : "Visits today"} />
            <Tile href="/caregiver/today" n={String(upcoming.length)} label="Visits in the next 30 days" />
          </div>
          <section aria-labelledby="next-h" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
            <h2 id="next-h" className="text-xl">
              Your next visit
            </h2>
            {next ? (
              <Link href="/caregiver/today" className="mt-3 flex items-center gap-4 rounded-xl bg-mist p-4 hover:bg-line">
                <span className="flex w-16 shrink-0 flex-col items-center rounded-lg bg-surface py-2 text-center">
                  <span className="text-sm font-bold text-accent uppercase">{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", month: "short" }).format(new Date(next.slot_start))}</span>
                  <span className="text-2xl leading-none font-bold">{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric" }).format(new Date(next.slot_start))}</span>
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">
                    {next.service_name} for {next.recipient_first_name}
                  </span>
                  <span className="block text-muted-foreground">
                    {dayKey.format(new Date(next.slot_start)) === today ? "Today" : longDay.format(new Date(next.slot_start))}, {time.format(new Date(next.slot_start))} to {time.format(new Date(next.slot_end))} · {next.area_name}
                  </span>
                </span>
              </Link>
            ) : (
              <p className="mt-2 text-muted-foreground">No visits booked yet. Keep your working times up to date and answer offers quickly.</p>
            )}
          </section>
        </>
      ) : (
        <section aria-labelledby="track-h" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <h2 id="track-h" className="text-xl">
            Where your application is
          </h2>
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
        </section>
      )}

      <div className="mt-6 flex flex-col gap-6">
        <IdCheckPanel returned={id_check === "done"} />
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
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
      </div>
    </>
  )
}
