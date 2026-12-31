import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { AdminsOnly } from "@/components/admin/quote-admins-only"
import { QuoteActions, QuoteForm } from "@/components/admin/quote-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { formatTime } from "@/components/ui/pickers"
import { requireArea } from "@/lib/auth/session"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { applyBps, formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import { QUOTE_STATUS_LABEL, lagosToday, quoteCareDays, quoteShownStatus, weekdaysLabel } from "@/lib/validation/quote"
import { quoteFormData } from "../data"

export const metadata: Metadata = { title: "Quote | Loving Keepers admin" }

const day = (d: string) => lagosDate(`${d}T12:00:00+01:00`)

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <AdminsOnly />
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const { data: q } = await supabase
    .from("quotes")
    .select(
      "*, services(name), author:profiles!quotes_created_by_fkey(full_name), family:profiles!quotes_family_profile_id_fkey(full_name), booking_requests!quotes_request_id_fkey(id, status)",
    )
    .eq("id", id)
    .maybeSingle()
  if (!q) notFound()
  const { services, familyFeeBps } = await quoteFormData()

  const shown = quoteShownStatus(q, lagosToday())
  const oneDay = q.start_date === q.end_date
  const days = oneDay ? 1 : quoteCareDays(q.start_date, q.end_date, q.weekdays).length
  const commission = applyBps(q.price_kobo, q.commission_bps)
  const fee = applyBps(q.price_kobo, familyFeeBps)

  return (
    <>
      <AdminNav current="quotes" />
      <Link href="/admin/quotes" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to quotes
      </Link>
      <h1 className="mt-2 text-3xl">{q.title}</h1>
      <p className="mt-2 text-lg">
        <span className={shown === "expired" ? "font-bold text-destructive" : "font-bold"}>{QUOTE_STATUS_LABEL[shown]}</span>
        {q.sent_at && ` · sent ${lagosDateTime(q.sent_at)}`}
        {q.responded_at && ` · answered ${lagosDateTime(q.responded_at)}`}
      </p>
      {q.custom_care_request_id && (
        <Link href={`/admin/custom-care/${q.custom_care_request_id}`} className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4">
          See the Build your care request it answers
        </Link>
      )}

      <div className="mt-6 flex flex-col gap-8">
        {q.status === "draft" ? (
          <>
            <Panel title="Send">
              <p className="mb-4 max-w-prose">
                Check the details below, save any changes, then send. The family is emailed a link and can accept until the end of{" "}
                {day(q.expires_on)}. Once sent, the quote can&apos;t be changed: withdraw it and write a new one instead.
              </p>
              <QuoteActions id={q.id} status="draft" email={q.email} />
            </Panel>
            <Panel title="Edit the draft">
              <QuoteForm
                id={q.id}
                services={services}
                familyFeeBps={familyFeeBps}
                initial={{
                  email: q.email,
                  fullName: q.full_name,
                  serviceCode: q.service_code,
                  title: q.title,
                  description: q.description,
                  startDate: q.start_date,
                  endDate: q.end_date,
                  startTime: q.start_time.slice(0, 5),
                  hoursPerDay: String(Number(q.hours_per_day)),
                  weekdays: q.weekdays,
                  price: String(q.price_kobo / 100),
                  commissionPercent: String(q.commission_bps / 100),
                  expiresOn: q.expires_on,
                  staffNote: q.staff_note,
                  conversationId: q.conversation_id,
                  customCareRequestId: q.custom_care_request_id,
                }}
              />
            </Panel>
          </>
        ) : (
          <>
            {q.status === "sent" && (
              <Panel title={shown === "expired" ? "Expired" : "Waiting for the family"}>
                <p className="mb-4 max-w-prose">
                  {shown === "expired"
                    ? "The family can no longer accept this quote. Withdraw it, and write a new one if they still need care."
                    : `The family can accept until the end of ${day(q.expires_on)}. If they can't find the email, send it again.`}
                </p>
                <QuoteActions id={q.id} status="sent" email={q.email} />
              </Panel>
            )}
            {q.status === "accepted" && q.booking_requests && (
              <Panel title="Accepted">
                <p>
                  {q.family?.full_name ?? "The family"} accepted. Match the care request as usual:{" "}
                  <Link href={`/admin/requests/${q.booking_requests.id}`} className="font-bold underline underline-offset-4">
                    open the request
                  </Link>
                  .
                </p>
              </Panel>
            )}
            {q.status === "declined" && (
              <Panel title="Declined">
                <p>{q.decline_reason ? `Their reason: ${q.decline_reason}` : "They did not give a reason."}</p>
              </Panel>
            )}
            <Panel title="The quote">
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr]">
                <dt className="font-bold">Family</dt>
                <dd>
                  {q.full_name ? `${q.full_name}, ` : ""}
                  {q.email}
                </dd>
                <dt className="font-bold">Service</dt>
                <dd>{q.services?.name}</dd>
                <dt className="font-bold">When</dt>
                <dd>
                  {oneDay ? day(q.start_date) : `${day(q.start_date)} to ${day(q.end_date)}, ${weekdaysLabel(q.weekdays).toLowerCase()}`} ·{" "}
                  {formatTime(q.start_time.slice(0, 5))} for {Number(q.hours_per_day)} hours · {days} care {days === 1 ? "day" : "days"}
                </dd>
                <dt className="font-bold">Included</dt>
                <dd className="whitespace-pre-line">{q.description || "Nothing more was written."}</dd>
                <dt className="font-bold">Care price</dt>
                <dd>{formatNaira(q.price_kobo)}</dd>
                <dt className="font-bold">Family pays</dt>
                <dd>{formatNaira(q.price_kobo + fee)} with the local booking fee</dd>
                <dt className="font-bold">Commission</dt>
                <dd>
                  {q.commission_bps / 100}% ({formatNaira(commission)}). The caregiver earns {formatNaira(q.price_kobo - commission)}.
                </dd>
                <dt className="font-bold">Open until</dt>
                <dd>{day(q.expires_on)}</dd>
              </dl>
            </Panel>
          </>
        )}
        <Panel title="Notes">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr]">
            <dt className="font-bold">Written by</dt>
            <dd>
              {q.author?.full_name ?? "Unknown"}, {lagosDateTime(q.created_at)}
            </dd>
            {q.status !== "draft" && (
              <>
                <dt className="font-bold">Staff note</dt>
                <dd className="whitespace-pre-line">{q.staff_note || "None"}</dd>
              </>
            )}
            {q.conversation_id && (
              <>
                <dt className="font-bold">From</dt>
                <dd>
                  <Link href={`/admin/inbox/${q.conversation_id}`} className="underline underline-offset-4">
                    the inbox conversation
                  </Link>
                </dd>
              </>
            )}
          </dl>
        </Panel>
      </div>
    </>
  )
}
