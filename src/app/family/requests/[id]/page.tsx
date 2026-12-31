import type { Metadata } from "next"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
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

  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">
        {r.services?.name ?? r.service_code} for {recipientName ?? "your relative"}
      </h1>
      {sent && (
        <div className="mt-4">
          <FormMessage tone="info">
            {r.status === "shortlisted"
              ? "Your care request has been received. Choose a caregiver below. You have not been charged."
              : "Thank you for contacting Loving Keepers. Your care request has been received. Our team will review the information and contact you about the next steps. You have not been charged."}
          </FormMessage>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-8">
        <Panel title={STAGE_LABEL[stage]}>
          {step >= 0 && (
            <ol aria-label="Progress" className="mb-5 flex flex-wrap gap-x-2 gap-y-2">
              {STAGE_STEPS.map((s, i) => (
                <li
                  key={s.stage}
                  aria-current={i === step ? "step" : undefined}
                  className={cn(
                    "rounded-full px-3 py-1 text-base",
                    i < step && "bg-mist text-muted-foreground",
                    i === step && "bg-primary font-bold text-primary-foreground",
                    i > step && "ring-1 ring-line text-muted-foreground",
                  )}
                >
                  {i < step && <span className="sr-only">Done: </span>}
                  {i === step && stage === "info_needed" ? "More information needed" : s.label}
                </li>
              ))}
            </ol>
          )}
          <p>{stage === "no_match" && r.no_match_reason ? `${STAGE_NEXT.no_match} ${r.no_match_reason}` : STAGE_NEXT[stage]}</p>
          {booking && (
            <Link
              href={`/family/bookings/${booking.id}`}
              className={cn(buttonVariants(), "mt-4")}
            >
              {booking.status === "awaiting_payment" ? "Review and pay" : "See the booking"}
            </Link>
          )}
        </Panel>

        {open && openQuestion && (
          <Panel title="A question from our team">
            <p className="mb-4 rounded-xl bg-mist p-4 whitespace-pre-line">{openQuestion.question}</p>
            <AnswerQuestionForm questionId={openQuestion.id} />
          </Panel>
        )}

        {profiles.length > 0 && (
          <section aria-labelledby="shortlist-heading">
            <h2 id="shortlist-heading" className="mb-4 text-2xl">
              {r.status === "shortlisted" ? `Caregivers for ${recipientName ?? "your relative"}` : "Your caregiver"}
            </h2>
            <Shortlist profiles={profiles} open={r.status === "shortlisted"} />
          </section>
        )}

        <Panel title="What you asked for">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            {r.packages?.name && (
              <>
                <dt className="font-bold">Package</dt>
                <dd>{r.packages.name}</dd>
              </>
            )}
            <dt className="font-bold">Starts</dt>
            <dd>{lagosDateTime(r.start_at)}</dd>
            <dt className="font-bold">Until</dt>
            <dd>{lagosDateTime(r.end_at)}</dd>
            {days.length > 0 ? (
              <>
                <dt className="font-bold">Days</dt>
                <dd>
                  {days.join(", ")}, {rule?.hours_per_day} hours a day
                </dd>
              </>
            ) : (
              <>
                <dt className="font-bold">Hours</dt>
                <dd>{Number(r.hours)}</dd>
              </>
            )}
            <dt className="font-bold">Care price</dt>
            <dd>
              {formatNaira(Number(r.quoted_service_kobo))}
              <span className="block text-base text-muted-foreground">
                The payment and protection fee is added when you pay. The final amount is shown before you pay.
              </span>
            </dd>
            <dt className="font-bold">Help with</dt>
            <dd className="whitespace-pre-line">{r.duties || "Not given"}</dd>
            {r.notes && (
              <>
                <dt className="font-bold">Notes</dt>
                <dd className="whitespace-pre-line">{r.notes}</dd>
              </>
            )}
          </dl>
        </Panel>

        {(questions ?? []).some((q) => q.answered_at) && (
          <Panel title="Questions and answers">
            <dl className="flex flex-col gap-4">
              {questions!
                .filter((q) => q.answered_at)
                .map((q) => (
                  <div key={q.id}>
                    <dt className="font-bold whitespace-pre-line">{q.question}</dt>
                    <dd className="mt-1 whitespace-pre-line">{q.answer}</dd>
                    <dd className="text-base text-muted-foreground">Answered {lagosDateTime(q.answered_at!)}</dd>
                  </div>
                ))}
            </dl>
          </Panel>
        )}

        {open && <CancelRequest id={r.id} />}
      </div>
    </>
  )
}
