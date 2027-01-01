import type { Metadata } from "next"
import { ClipboardList, MessageCircleQuestion, MessagesSquare } from "lucide-react"
import { notFound } from "next/navigation"
import { BackLink, Card, Fact, Facts, Hero, HeroLink, PageTitle, Pill, Stepper, TwoCol } from "@/components/family/page-ui"
import { CancelRequest } from "@/components/family/request-actions"
import { Shortlist, type ShortlistProfile } from "@/components/family/shortlist"
import { SIGNED_URL_SECONDS } from "@/lib/caregiver/data"
import { FormMessage } from "@/components/ui/field"
import { getFamily } from "@/lib/family/data"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { STAGE_LABEL, STAGE_NEXT, STAGE_STEPS, requestStage, stageStep } from "@/lib/family/stage"
import { AnswerQuestionForm } from "@/components/family/request-question"
import { WEEKDAYS } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Your care request | Loving Keepers" }

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ sent?: string }>
}) {
  const [{ id }, { sent }] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase } = await getFamily()
  const { data: r } = await supabase
    .from("booking_requests")
    .select("*, services(name), packages:package_code(name), care_recipients(name)")
    .eq("id", id)
    .maybeSingle()
  if (!r) notFound()

  let recipientName: string | undefined = r.care_recipients?.name
  if (!recipientName) {
    // A care circle member can't read the recipient's record; the circle gives the name.
    const { data: circles } = await supabase.rpc("my_care_circles")
    recipientName = circles?.find((c) => c.care_recipient_id === r.care_recipient_id)?.recipient_name
  }
  const rule = r.schedule_rule as { weekdays?: number[]; hours_per_day?: number } | null
  const days = rule?.weekdays ? WEEKDAYS.filter((d) => rule.weekdays!.includes(d.value)).map((d) => d.label) : []
  const open = r.status === "requested" || r.status === "shortlisted"
  const bookingsQuery = supabase.from("bookings").select("id, status, created_at").eq("request_id", r.id).order("created_at", { ascending: false })
  const questionsQuery = supabase.from("request_questions").select("id, question, asked_at, answer, answered_at").eq("request_id", r.id).order("asked_at")
  const [{ data: bookings }, { data: questions }] = await Promise.all([bookingsQuery, questionsQuery])
  // The live booking if there is one, otherwise the latest (cancelled) one.
  const booking = bookings?.find((b) => b.status !== "cancelled") ?? null
  const openQuestion = (questions ?? []).find((q) => !q.answered_at) ?? null
  const stage = requestStage({
    status: r.status,
    reviewStartedAt: r.review_started_at,
    openQuestion: open && !!openQuestion,
    bookingStatus: booking?.status ?? bookings?.[0]?.status ?? null,
  })
  const step = stageStep(stage)

  let profiles: ShortlistProfile[] = []
  if (r.status === "shortlisted" || r.status === "booked") {
    const { data: rows } = await supabase.rpc("request_shortlist", { p_request_id: r.id })
    const visible = (rows ?? []).filter((row) => r.status === "shortlisted" || row.chosen)
    profiles = await Promise.all(
      visible.map(async (row) => ({
        id: row.shortlist_id,
        firstName: row.first_name,
        photoUrl: row.photo_path
          ? ((await supabase.storage.from("caregiver-photos").createSignedUrl(row.photo_path, SIGNED_URL_SECONDS)).data?.signedUrl ?? null)
          : null,
        services: row.services,
        yearsExperience: row.years_experience,
        languages: row.languages,
        bio: row.bio,
        rating: row.rating === null ? null : Number(row.rating),
        reviewCount: row.review_count,
        chosen: row.chosen,
      })),
    )
  }

  const act = stage === "info_needed" || stage === "choose" || stage === "awaiting_payment"
  const who = recipientName ?? "your relative"

  return (
    <>
      <BackLink href="/account/bookings">Bookings</BackLink>
      <PageTitle
        eyebrow="Care request"
        title={`${r.services?.name ?? r.service_code} for ${who}`}
        badge={<Pill tone={act ? "act" : stage === "no_match" || stage === "cancelled" ? "quiet" : "ok"}>{STAGE_LABEL[stage]}</Pill>}
      />
      {sent && (
        <div className="mt-4">
          <FormMessage tone="info">
            {r.status === "shortlisted"
              ? "Your care request has been received. Choose a caregiver below. You have not been charged."
              : "Thank you for contacting Loving Keepers. Your care request has been received. Our team will review the information and contact you about the next steps. You have not been charged."}
          </FormMessage>
        </div>
      )}

      {step >= 0 && (
        <div className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <Stepper steps={STAGE_STEPS.map((x, i) => (i === step && stage === "info_needed" ? "More information needed" : x.label))} current={step} />
        </div>
      )}

      <TwoCol
        main={
          <>
            <Hero eyebrow="What happens next" title={STAGE_LABEL[stage]} tone={act ? "act" : "calm"}>
              <p>{stage === "no_match" && r.no_match_reason ? `${STAGE_NEXT.no_match} ${r.no_match_reason}` : STAGE_NEXT[stage]}</p>
              {booking && (
                <HeroLink href={`/account/bookings/${booking.id}`} tone={act ? "act" : "calm"}>
                  {booking.status === "awaiting_payment" ? "Review and pay" : "See the booking"}
                </HeroLink>
              )}
            </Hero>

            {open && openQuestion && (
              <Card title="A question from our team" icon={MessageCircleQuestion} className="ring-2 ring-tint-marigold">
                <p className="mb-4 rounded-xl bg-mist p-4 whitespace-pre-line">{openQuestion.question}</p>
                <AnswerQuestionForm questionId={openQuestion.id} />
              </Card>
            )}

            {profiles.length > 0 && (
              <section aria-labelledby="shortlist-heading">
                <h2 id="shortlist-heading" className="mb-4 text-2xl">
                  {r.status === "shortlisted" ? `Caregivers for ${who}` : "Your caregiver"}
                </h2>
                <Shortlist profiles={profiles} open={r.status === "shortlisted"} />
              </section>
            )}

            {(questions ?? []).some((q) => q.answered_at) && (
              <Card title="Questions and answers" icon={MessagesSquare}>
                <dl className="flex flex-col divide-y divide-line">
                  {questions!
                    .filter((q) => q.answered_at)
                    .map((q) => (
                      <div key={q.id} className="py-3 first:pt-0 last:pb-0">
                        <dt className="font-bold whitespace-pre-line">{q.question}</dt>
                        <dd className="mt-1 whitespace-pre-line">{q.answer}</dd>
                        <dd className="text-base text-muted-foreground">Answered {lagosDateTime(q.answered_at!)}</dd>
                      </div>
                    ))}
                </dl>
              </Card>
            )}
          </>
        }
        side={
          <>
            <Card title="What you asked for" icon={ClipboardList}>
              <Facts>
                {r.packages?.name && <Fact label="Package">{r.packages.name}</Fact>}
                <Fact label="Starts">{lagosDateTime(r.start_at)}</Fact>
                <Fact label="Until">{lagosDateTime(r.end_at)}</Fact>
                {days.length > 0 ? (
                  <Fact label="Days">
                    {days.join(", ")}, {rule?.hours_per_day} hours a day
                  </Fact>
                ) : (
                  <Fact label="Hours">{Number(r.hours)}</Fact>
                )}
                <Fact label="Care price">
                  <span className="text-xl font-bold">{formatNaira(Number(r.quoted_service_kobo))}</span>
                  <span className="block text-base text-muted-foreground">The payment and protection fee is added when you pay. The final amount is shown before you pay.</span>
                </Fact>
                <Fact label="Help with">
                  <span className="whitespace-pre-line">{r.duties || "Not given"}</span>
                </Fact>
                {r.notes && (
                  <Fact label="Notes">
                    <span className="whitespace-pre-line">{r.notes}</span>
                  </Fact>
                )}
              </Facts>
            </Card>
            {open && <CancelRequest id={r.id} />}
          </>
        }
      />
    </>
  )
}
