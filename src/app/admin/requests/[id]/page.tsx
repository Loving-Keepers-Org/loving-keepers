import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { CandidateList, NoMatchForm, ReviewForm, ShortlistTable, type Candidate } from "@/components/admin/matching-controls"
import { AskFamilyForm, RecordAnswerForm, StartReviewButton } from "@/components/admin/request-question-controls"
import { STAGE_LABEL, requestStage } from "@/lib/family/stage"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import { URGENT_HOURS, isUrgent } from "@/lib/urgency"
import { CARE_NEED_LABEL, CONTACT_METHOD_LABEL, GENDER_LABEL, type CareNeed, type ContactMethod } from "@/lib/validation/booking"
import { AGE_BAND_LABEL, PASSPORT_FIELDS, REQUEST_STATUS_LABEL, WEEKDAYS } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Match a request | Loving Keepers admin" }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl bg-card p-5 sm:p-6">
      <h2 className="mb-4 text-xl">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-bold">{label}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </>
  )
}

export default async function MatchRequest({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const { data: r } = await supabase
    .from("booking_requests")
    .select(
      "*, services(name), packages:package_code(name), quotes!booking_requests_quote_id_fkey(commission_bps), family:profiles!booking_requests_family_profile_id_fkey(full_name, phone, email, country), reviewer:profiles!booking_requests_reviewed_by_fkey(full_name), care_recipients(*, service_areas(name), support_passports(*))",
    )
    .eq("id", id)
    .maybeSingle()
  if (!r) notFound()
  const open = r.status === "requested" || r.status === "shortlisted"

  const [candidates, shortlist, maxSend, questions, bookings] = await Promise.all([
    open ? supabase.rpc("match_candidates", { p_request_id: r.id }) : Promise.resolve({ data: [] }),
    supabase
      .from("shortlists")
      .select("id, score, availability_confirmed, sent_to_family_at, chosen, caregivers(profiles(full_name, phone))")
      .eq("request_id", r.id)
      .order("score", { ascending: false }),
    supabase.from("settings").select("value").eq("key", "shortlist_max_send").maybeSingle(),
    supabase
      .from("request_questions")
      .select("id, question, asked_at, asked_by, answer, answered_at, answered_by")
      .eq("request_id", r.id)
      .order("asked_at"),
    supabase.from("bookings").select("status, created_at").eq("request_id", r.id).order("created_at", { ascending: false }),
  ])
  const qs = questions.data ?? []
  // Names of the staff and family members involved, in one lookup.
  const peopleIds = [...new Set([r.review_started_by, ...qs.flatMap((q) => [q.asked_by, q.answered_by])].filter((x): x is string => !!x))]
  const { data: people } = peopleIds.length
    ? await supabase.from("profiles").select("id, full_name, role").in("id", peopleIds)
    : { data: [] as { id: string; full_name: string; role: string }[] }
  const person = new Map((people ?? []).map((p) => [p.id, p]))
  const openQuestion = qs.find((q) => !q.answered_at) ?? null
  const liveBooking = (bookings.data ?? []).find((b) => b.status !== "cancelled") ?? bookings.data?.[0]
  const stage = requestStage({
    status: r.status,
    reviewStartedAt: r.review_started_at,
    openQuestion: open && !!openQuestion,
    bookingStatus: liveBooking?.status ?? null,
  })

  const rec = r.care_recipients
  const passport = rec?.support_passports
  const rule = r.schedule_rule as { weekdays?: number[]; hours_per_day?: number; start_time?: string } | null
  const days = rule?.weekdays ? WEEKDAYS.filter((d) => rule.weekdays!.includes(d.value)).map((d) => d.label) : []

  const rankList: Candidate[] = (candidates.data ?? []).map((c) => ({
    caregiverId: c.caregiver_id,
    name: c.full_name,
    phone: c.phone,
    homeArea: c.home_area,
    score: Number(c.score),
    reasons: c.reasons as Candidate["reasons"],
    onShortlist: c.shortlist_id !== null,
  }))

  return (
    <>
      <AdminNav current="requests" />
      <Link href={`/admin/requests?status=${r.status}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to requests
      </Link>
      <h1 className="mt-2 text-3xl">
        {r.services?.name} for {rec?.name}
      </h1>
      <p className="mt-2 text-muted-foreground">
        <span className={stage === "info_needed" ? "font-bold text-foreground" : undefined}>{STAGE_LABEL[stage]}</span> · {REQUEST_STATUS_LABEL[r.status]} · sent{" "}
        {lagosDateTime(r.created_at)}
      </p>
      {isUrgent(r.start_at, r.created_at) && (
        <p className="mt-3 inline-flex rounded-full bg-destructive px-3 py-1 font-bold text-white">Urgent: care starts within {URGENT_HOURS} hours of the request</p>
      )}

      <div className="mt-8 flex flex-col gap-8">
        <Section title="The request">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
            {r.packages?.name && <Row label="Package">{r.packages.name}</Row>}
            {r.quote_id && (
              <Row label="Custom quote">
                {access.session.profile.role === "admin" ? (
                  <Link href={`/admin/quotes/${r.quote_id}`} className="underline underline-offset-4">
                    Accepted quote
                  </Link>
                ) : (
                  "From a custom quote an admin wrote"
                )}
                {r.quotes ? `, ${r.quotes.commission_bps / 100}% commission` : ""}
              </Row>
            )}
            <Row label="Starts">{lagosDateTime(r.start_at)}</Row>
            <Row label="Ends">{lagosDateTime(r.end_at)}</Row>
            {days.length > 0 ? (
              <Row label="Days">
                {days.join(", ")} from {rule?.start_time}, {rule?.hours_per_day} hours a day
              </Row>
            ) : (
              <Row label="Hours">{Number(r.hours)}</Row>
            )}
            <Row label="Care price">{formatNaira(Number(r.quoted_service_kobo))}</Row>
            <Row label="Help with">{r.duties || "Not given"}</Row>
            {r.notes && <Row label="Notes">{r.notes}</Row>}
            {r.care_needs.length > 0 && <Row label="Help needed">{r.care_needs.map((n) => CARE_NEED_LABEL[n as CareNeed] ?? n).join(", ")}</Row>}
            <Row label="Contact by">{CONTACT_METHOD_LABEL[r.contact_method as ContactMethod] ?? r.contact_method}</Row>
            <Row label="Confirmation">{r.terms_accepted_at ? `Accepted ${lagosDateTime(r.terms_accepted_at)}` : "Not recorded"}</Row>
            <Row label="Family">
              {r.family?.full_name}
              {r.family?.phone && (
                <>
                  {" · "}
                  <a href={`tel:${r.family.phone}`} className="underline underline-offset-4">
                    {r.family.phone}
                  </a>
                </>
              )}
              {r.is_diaspora ? ` · paying from abroad (${r.family?.country})` : ""}
            </Row>
            {r.status === "no_match" && r.no_match_reason && <Row label="No match because">{r.no_match_reason}</Row>}
          </dl>
        </Section>

        {rec && (
          <Section title={`About ${rec.name}`}>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              <Row label="Age group">{AGE_BAND_LABEL[rec.age_band]}</Row>
              {rec.gender && <Row label="Gender">{GENDER_LABEL[rec.gender as keyof typeof GENDER_LABEL] ?? rec.gender}</Row>}
              <Row label="Area">{rec.service_areas?.name ?? "Not set"}</Row>
              <Row label="Address">{rec.address}</Row>
              <Row label="Languages at home">{rec.languages.length ? rec.languages.join(", ") : "Not given"}</Row>
              {rec.health_notes && <Row label="Health notes">{rec.health_notes}</Row>}
              {rec.mobility_notes && <Row label="Moving around">{rec.mobility_notes}</Row>}
              {rec.routines && <Row label="Routine">{rec.routines}</Row>}
              <Row label="Emergency contact">
                {rec.emergency_contact_name}, {rec.emergency_contact_phone}
              </Row>
            </dl>
            {passport && (
              <>
                <h3 className="mt-6 text-lg">Support Passport, version {passport.version}</h3>
                <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
                  {PASSPORT_FIELDS.filter((f) => passport[f.key]).map((f) => (
                    <Row key={f.key} label={f.label}>
                      {passport[f.key]}
                    </Row>
                  ))}
                </dl>
              </>
            )}
          </Section>
        )}

        {r.needs_review && (
          <Section title="Coordinator review">
            {r.reviewed_at ? (
              <p>
                Reviewed by {r.reviewer?.full_name ?? "a coordinator"} on {lagosDateTime(r.reviewed_at)}: {r.review_note}
              </p>
            ) : open ? (
              <>
                <p className="mb-4">
                  This is a sensitive request (special needs, overnight, live-in or postpartum). Read the details above and
                  speak to the family before any profile is sent.
                </p>
                <ReviewForm requestId={r.id} />
              </>
            ) : (
              <p className="text-muted-foreground">Not reviewed.</p>
            )}
          </Section>
        )}

        <Section title="Progress and questions">
          <p className="mb-4">
            The family sees: <span className="font-bold">{STAGE_LABEL[stage]}</span>.
            {r.review_started_at &&
              ` Work started ${lagosDateTime(r.review_started_at)}${r.review_started_by && person.get(r.review_started_by) ? ` by ${person.get(r.review_started_by)!.full_name}` : ""}.`}
          </p>
          {qs.length > 0 && (
            <ol className="mb-5 flex flex-col gap-4">
              {qs.map((q) => (
                <li key={q.id} className="rounded-xl bg-mist p-4">
                  <p className="text-base text-muted-foreground">
                    {(q.asked_by && person.get(q.asked_by)?.full_name) || "A coordinator"} asked, {lagosDateTime(q.asked_at)}
                  </p>
                  <p className="font-bold whitespace-pre-line">{q.question}</p>
                  {q.answered_at ? (
                    <>
                      <p className="mt-2 whitespace-pre-line">{q.answer}</p>
                      <p className="text-base text-muted-foreground">
                        {(() => {
                          const who = q.answered_by ? person.get(q.answered_by) : undefined
                          return who && (who.role === "coordinator" || who.role === "admin") ? `Recorded by ${who.full_name}` : "Answered by the family"
                        })()}
                        , {lagosDateTime(q.answered_at)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 font-bold">Waiting for the family&apos;s answer.</p>
                      {open && <RecordAnswerForm requestId={r.id} questionId={q.id} />}
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
          {open && (
            <div className="flex flex-wrap gap-3">
              {!r.review_started_at && <StartReviewButton requestId={r.id} />}
              {!openQuestion && <AskFamilyForm requestId={r.id} />}
            </div>
          )}
        </Section>

        <Section title="Shortlist">
          <ShortlistTable
            requestId={r.id}
            open={open}
            maxSend={Number(maxSend.data?.value ?? 3)}
            blockedByReview={r.needs_review && !r.reviewed_at}
            rows={(shortlist.data ?? []).map((s) => ({
              id: s.id,
              name: s.caregivers?.profiles?.full_name ?? "Caregiver",
              phone: s.caregivers?.profiles?.phone ?? null,
              score: Number(s.score),
              confirmed: s.availability_confirmed,
              sent: Boolean(s.sent_to_family_at),
              chosen: s.chosen,
            }))}
          />
        </Section>

        {open && (
          <Section title="Ranked caregivers">
            <p className="mb-4 text-muted-foreground">
              Everyone here is approved for this service and age group, within their travel radius, and free for every
              visit with the travel buffer. Ring the top few before shortlisting.
            </p>
            <CandidateList requestId={r.id} candidates={rankList} open={open} />
          </Section>
        )}

        {open && !(shortlist.data ?? []).some((s) => s.chosen) && <NoMatchForm requestId={r.id} />}
      </div>
    </>
  )
}
