import type { Metadata } from "next"
import Link from "next/link"
import { Panel } from "@/components/caregiver/wizard-shell"
import { SharedCircles } from "@/components/family/care-circle"
import { buttonVariants } from "@/components/ui/button"
import { getFamily, getRecipients } from "@/lib/family/data"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { lagosToday } from "@/lib/validation/quote"
import { STAGE_LABEL, requestStage } from "@/lib/family/stage"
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

  return (
    <>
      <h1 className="text-3xl">Welcome, {firstName}</h1>
      <div className="mt-6 flex flex-wrap gap-3">
        {canRequest ? (
          <Link href="/family/requests/new" className={buttonVariants()}>
            Request care
          </Link>
        ) : null}
        <Link
          href="/family/people/new"
          className={buttonVariants({
            variant: canRequest ? "outline" : "default",
          })}
        >
          Add someone who needs care
        </Link>
      </div>

      <div className="mt-10 flex flex-col gap-8">
        {quotes.length > 0 && (
          <Panel title="Quotes waiting for your answer">
            <ul className="flex flex-col gap-2">
              {quotes.map((q) => (
                <li key={q.id}>
                  <Link
                    href={`/family/quotes/${q.id}`}
                    className="flex min-h-11 flex-col rounded-md bg-mist px-3 py-2.5 hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="font-bold">{q.title}</span>
                    <span className="text-base text-muted-foreground">
                      {formatNaira(q.price_kobo)} for the care · open until {lagosDate(`${q.expires_on}T12:00:00+01:00`)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="Your requests">
          {(requests.data ?? []).length === 0 ? (
            <p className="text-muted-foreground">
              No requests yet. When you send one, you choose from checked caregivers who are free at your times.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {requests.data!.map((r) => {
                const live = r.bookings.find((b) => b.status !== "cancelled")
                const latest = [...r.bookings].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
                const stage = requestStage({
                  status: r.status,
                  reviewStartedAt: r.review_started_at,
                  openQuestion: asked.has(r.id),
                  bookingStatus: live?.status ?? latest?.status ?? null,
                })
                return (
                  <li key={r.id}>
                    <Link
                      href={live ? `/family/bookings/${live.id}` : `/family/requests/${r.id}`}
                      className="flex min-h-11 flex-col rounded-md bg-mist px-3 py-2.5 hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="font-bold">
                        {r.services?.name ?? r.service_code} for{" "}
                        {r.care_recipients?.name ?? circleName.get(r.care_recipient_id) ?? "your relative"}
                      </span>
                      <span className="text-base text-muted-foreground">
                        {lagosDateTime(r.start_at)} ·{" "}
                        <span className={stage === "info_needed" || stage === "choose" || stage === "awaiting_payment" ? "font-bold text-foreground" : undefined}>
                          {STAGE_LABEL[stage]}
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel title="People you care for">
          {recipients.length === 0 ? (
            <p className="text-muted-foreground">
              Start by adding the person who needs care: their details, an emergency contact, and their consent.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recipients.map((r) => {
                const passport = r.support_passports
                return (
                  <li key={r.id}>
                    <Link
                      href={`/family/people/${r.id}`}
                      className="flex min-h-11 flex-col rounded-md bg-mist px-3 py-2.5 hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="font-bold">{r.name}</span>
                      <span className="text-base text-muted-foreground">
                        {AGE_BAND_LABEL[r.age_band]}
                        {r.service_areas?.name ? `, ${r.service_areas.name}` : ""}.{" "}
                        {r.consent_recorded_at ? "Consent recorded." : "Consent still needed."}
                        {passport ? ` Support passport version ${passport.version}.` : ""}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        {shared.length > 0 && (
          <Panel title="Care circles you are part of">
            <SharedCircles
              circles={shared.map((c) => ({
                id: c.id,
                recipientName: c.recipient_name,
                familyName: c.family_name,
                canManage: c.can_manage_bookings,
                accepted: Boolean(c.accepted_at),
              }))}
            />
          </Panel>
        )}
      </div>
    </>
  )
}
