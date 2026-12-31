import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { SharedCircles } from "@/components/family/care-circle"
import { getFamily, getRecipients } from "@/lib/family/data"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { lagosToday } from "@/lib/validation/quote"
import { STAGE_LABEL, STAGE_NEXT, requestStage, type Stage } from "@/lib/family/stage"
import { AGE_BAND_LABEL } from "@/lib/validation/family"

export const metadata: Metadata = {
  title: "Your family dashboard | Loving Keepers",
}

export default async function FamilyHome() {
  const { supabase, profile } = await getFamily()
  const [recipients, requests, circles] = await Promise.all([
    getRecipients(),
    supabase
      .from("booking_requests")
      .select("id, status, start_at, hours, service_code, care_recipient_id, review_started_at, care_recipients(name), services(name), bookings(id, status, created_at)")
      .order("start_at", { ascending: false })
      .limit(20),
    supabase.rpc("my_care_circles"),
  ])
  // Quotes sent to this email that are still open (row level security limits them to this person).
  const { data: quoteRows } = await supabase
    .from("quotes")
    .select("id, title, price_kobo, expires_on, status")
    .eq("status", "sent")
    .gte("expires_on", lagosToday())
    .order("expires_on")
  const quotes = quoteRows ?? []
  const requestIds = (requests.data ?? []).map((r) => r.id)
  const { data: waiting } = requestIds.length
    ? await supabase.from("request_questions").select("request_id").is("answered_at", null).in("request_id", requestIds)
    : { data: [] as { request_id: string }[] }
  const asked = new Set((waiting ?? []).map((w) => w.request_id))
  const firstName = profile.full_name.split(" ")[0]
  const shared = circles.data ?? []
  // Care circle members can't read the recipient's record, so their names come from the circle.
  const circleName = new Map(shared.map((c) => [c.care_recipient_id, c.recipient_name]))
  const canRequest = recipients.some((r) => r.consent_recorded_at) || shared.some((c) => c.accepted_at && c.can_manage_bookings)

  const rows = (requests.data ?? []).map((r) => {
    const live = r.bookings.find((b) => b.status !== "cancelled")
    const latest = [...r.bookings].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    const stage = requestStage({ status: r.status, reviewStartedAt: r.review_started_at, openQuestion: asked.has(r.id), bookingStatus: live?.status ?? latest?.status ?? null })
    return { r, stage, href: live ? `/family/bookings/${live.id}` : `/family/requests/${r.id}`, who: r.care_recipients?.name ?? circleName.get(r.care_recipient_id) ?? "your relative" }
  })
  const act = rows.find((x) => x.stage === "info_needed" || x.stage === "choose" || x.stage === "awaiting_payment")
  const soon = rows.filter((x) => (x.stage === "confirmed" || x.stage === "in_progress") && new Date(x.r.start_at) > new Date(Date.now() - 86_400_000)).sort((a, b) => a.r.start_at.localeCompare(b.r.start_at))[0]
  const noConsent = recipients.find((r) => !r.consent_recorded_at)
  const next: { title: string; text: string; href: string; cta: string; tone: "act" | "calm" } = quotes[0]
    ? { title: "Your quote is ready", text: `${quotes[0].title}: ${formatNaira(quotes[0].price_kobo)}. Open until ${lagosDate(`${quotes[0].expires_on}T12:00:00+01:00`)}.`, href: `/family/quotes/${quotes[0].id}`, cta: "See the quote", tone: "act" }
    : act
      ? {
          title: act.stage === "choose" ? "Choose your caregiver" : act.stage === "awaiting_payment" ? "Pay to confirm your booking" : "We have a question for you",
          text: `${act.r.services?.name ?? "Care"} for ${act.who}, from ${lagosDateTime(act.r.start_at)}. ${STAGE_NEXT[act.stage]}`,
          href: act.href,
          cta: act.stage === "choose" ? "See your caregivers" : act.stage === "awaiting_payment" ? "Pay now" : "Answer the question",
          tone: "act",
        }
      : recipients.length === 0 && shared.length === 0
        ? { title: "Add the person who needs care", text: "Their details, an emergency contact and their consent. Then you can request care in a few minutes.", href: "/family/people/new", cta: "Add someone", tone: "act" }
        : noConsent && !canRequest
          ? { title: `Record consent for ${noConsent.name}`, text: "We need their consent before a caregiver can visit.", href: `/family/people/${noConsent.id}#consent`, cta: "Record consent", tone: "act" }
          : soon
            ? { title: soon.stage === "in_progress" ? "Care is under way" : "Your next booking", text: `${soon.r.services?.name ?? "Care"} for ${soon.who}, ${lagosDateTime(soon.r.start_at)}.`, href: soon.href, cta: "See the booking", tone: "calm" }
            : { title: "Need care?", text: "Tell us who it is for and when. You choose from checked caregivers who are free at your times.", href: "/family/requests/new", cta: "Request care", tone: "calm" }

  return (
    <>
      <p className="text-muted-foreground">{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
      <h1 className="text-3xl">Welcome, {firstName}</h1>

      <section aria-labelledby="next-h" className={`mt-6 rounded-2xl p-5 sm:p-6 ${next.tone === "act" ? "bg-accent text-white" : "bg-tint-sky"}`}>
        <p className={`text-sm font-bold tracking-[0.12em] uppercase ${next.tone === "act" ? "text-white/80" : "text-foreground/70"}`}>What happens next</p>
        <h2 id="next-h" className={`mt-1 text-2xl ${next.tone === "act" ? "text-white" : ""}`}>
          {next.title}
        </h2>
        <p className="mt-2 max-w-prose">{next.text}</p>
        <Link href={next.href} className={`mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 font-bold ${next.tone === "act" ? "bg-white text-foreground hover:bg-mist" : "bg-accent text-white hover:bg-accent-hover"}`}>
          {next.cta}
          <ChevronRight aria-hidden className="size-5" />
        </Link>
      </section>

      {quotes.length > 1 && (
        <section aria-labelledby="quotes-h" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <h2 id="quotes-h" className="text-xl">
            Quotes waiting for your answer
          </h2>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {quotes.map((q) => (
              <li key={q.id}>
                <Link href={`/family/quotes/${q.id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:text-accent">
                  <span>
                    <span className="block font-bold">{q.title}</span>
                    <span className="block text-base text-muted-foreground">
                      {formatNaira(q.price_kobo)} · open until {lagosDate(`${q.expires_on}T12:00:00+01:00`)}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="requests-h" className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <h2 id="requests-h" className="text-xl">
            Your care
          </h2>
          {rows.length === 0 ? (
            <p className="mt-2 text-muted-foreground">No requests yet. When you send one, you choose from checked caregivers who are free at your times.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-line">
              {rows.map(({ r, stage, href, who }) => (
                <li key={r.id}>
                  <Link href={href} className="flex min-h-16 flex-col items-start gap-1.5 py-3 hover:text-accent sm:flex-row sm:items-center sm:gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">
                        {r.services?.name ?? r.service_code} for {who}
                      </span>
                      <span className="block text-base text-muted-foreground">{lagosDateTime(r.start_at)}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap ${STAGE_TONE[stage]}`}>{STAGE_LABEL[stage]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="people-h" className="rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="people-h" className="text-xl">
              People you care for
            </h2>
            <Link href="/family/people/new" className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
              Add
            </Link>
          </div>
          {recipients.length === 0 ? (
            <p className="mt-2 text-muted-foreground">Start by adding the person who needs care: their details, an emergency contact, and their consent.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {recipients.map((r) => (
                <li key={r.id}>
                  <Link href={`/family/people/${r.id}`} className="flex items-center gap-3 rounded-xl bg-mist p-3 hover:bg-line">
                    <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-tint-lilac font-bold">
                      {r.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((x) => x[0]?.toUpperCase())
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{r.name}</span>
                      <span className="block text-base text-muted-foreground">
                        {AGE_BAND_LABEL[r.age_band]}
                        {r.service_areas?.name ? `, ${r.service_areas.name}` : ""}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-sm font-bold whitespace-nowrap ${r.consent_recorded_at ? "bg-tint-sky" : "bg-tint-marigold"}`}>{r.consent_recorded_at ? "Consent recorded" : "Consent needed"}</span>
                        {r.support_passports && <span className="rounded-full bg-surface px-2 py-0.5 text-sm whitespace-nowrap">Support passport v{r.support_passports.version}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {shared.length > 0 && (
        <section aria-labelledby="circles-h" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <h2 id="circles-h" className="mb-3 text-xl">
            Care circles you are part of
          </h2>
          <SharedCircles
            circles={shared.map((c) => ({
              id: c.id,
              recipientName: c.recipient_name,
              familyName: c.family_name,
              canManage: c.can_manage_bookings,
              accepted: Boolean(c.accepted_at),
            }))}
          />
        </section>
      )}
    </>
  )
}

const STAGE_TONE: Record<Stage, string> = {
  received: "bg-mist",
  under_review: "bg-mist",
  info_needed: "bg-tint-marigold",
  choose: "bg-tint-marigold",
  awaiting_payment: "bg-tint-marigold",
  confirmed: "bg-tint-sky",
  in_progress: "bg-tint-sky",
  care_finished: "bg-tint-lilac",
  issue: "bg-tint-coral",
  completed: "bg-mist text-muted-foreground",
  no_match: "bg-tint-coral",
  cancelled: "bg-mist text-muted-foreground",
}
