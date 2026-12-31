import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { CustomCareDetailsForm, CustomCareStatusForm } from "@/components/admin/custom-care-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { primaryButton } from "@/components/site/site-header"
import { CUSTOM_CARE_STATUS_HINT, CUSTOM_CARE_STATUS_LABEL, arrangementLabel, durationLabel, recipientLabel } from "@/lib/admin/custom-care"
import { requireArea } from "@/lib/auth/session"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import { AGE_BAND_LABEL } from "@/lib/validation/caregiver"
import { CONTACT_METHODS, GENDERS, isScheduled } from "@/lib/validation/custom-care"
import { QUOTE_STATUS_LABEL, lagosToday, quoteShownStatus, weekdaysLabel } from "@/lib/validation/quote"

export const metadata: Metadata = { title: "Custom care request | Loving Keepers admin" }

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === "" || children === null || children === undefined) return null
  return (
    <>
      <dt className="font-bold">{label}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </>
  )
}

export default async function CustomCareRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const isAdmin = access.session.profile.role === "admin"
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const { data: r } = await supabase.from("custom_care_requests").select("*").eq("id", id).maybeSingle()
  if (!r) notFound()
  const [{ data: services }, { data: quotes }, { data: staff }] = await Promise.all([
    supabase.from("services").select("code, name").in("code", r.services),
    supabase.from("quotes").select("id, title, status, price_kobo, expires_on, created_at").eq("custom_care_request_id", r.id).order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name").in("role", ["coordinator", "admin"]).eq("status", "active").order("full_name"),
  ])
  const serviceName = new Map((services ?? []).map((s) => [s.code, s.name]))
  const today = lagosToday()
  const contactBy = CONTACT_METHODS.find((c) => c[0] === r.contact_method)?.[1]

  return (
    <>
      <AdminNav current="custom-care" />
      <Link href="/admin/custom-care" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to custom care
      </Link>
      <h1 className="mt-2 text-3xl">{r.full_name}</h1>
      <p className="mt-2 text-lg">
        <span className="font-bold">{CUSTOM_CARE_STATUS_LABEL[r.status]}</span> since {lagosDateTime(r.status_changed_at)} · sent {lagosDateTime(r.created_at)}
      </p>
      <p className="mt-1 text-muted-foreground">
        {CUSTOM_CARE_STATUS_HINT[r.status]}
        {r.status === "closed" && r.closed_reason ? ` ${r.closed_reason}` : ""}
      </p>

      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Contact">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
            <Row label="Email">
              <a href={`mailto:${r.email}`} className="underline underline-offset-4">
                {r.email}
              </a>
            </Row>
            <Row label="Phone">
              {r.phone && (
                <a href={`tel:${r.phone}`} className="underline underline-offset-4">
                  {r.phone}
                </a>
              )}
            </Row>
            <Row label="Prefers">{contactBy}</Row>
            <Row label="Lives outside Nigeria">{r.abroad ? "Yes" : ""}</Row>
            <Row label="Messages">
              {r.conversation_id ? (
                <Link href={`/admin/inbox/${r.conversation_id}`} className="font-bold underline underline-offset-4">
                  Open the Inbox conversation to reply
                </Link>
              ) : (
                "No conversation"
              )}
            </Row>
          </dl>
        </Panel>

        <Panel title="What they asked for">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
            <Row label="Care for">
              {recipientLabel(r.recipient)}
              {r.age_band ? `, ${AGE_BAND_LABEL[r.age_band].toLowerCase()}` : ""}
            </Row>
            <Row label="Where">{r.location}</Row>
            <Row label="Help needed">{r.services.map((c) => serviceName.get(c) ?? c).join(", ")}</Row>
            <Row label="Arrangement">{arrangementLabel(r.arrangement)}</Row>
            <Row label="Days">{r.weekdays.length ? weekdaysLabel(r.weekdays) : ""}</Row>
            <Row label="Hours">{isScheduled(r.arrangement) && r.hours_per_day ? `${Number(r.hours_per_day)} hours a day from ${r.start_time?.slice(0, 5)}` : ""}</Row>
            <Row label="How long">{durationLabel(r.duration)}</Row>
            <Row label="Start">{r.start_on ? lagosDate(`${r.start_on}T12:00:00+01:00`) : "Not set"}</Row>
            <Row label="Caregiver">{r.caregiver_gender === "any" ? "" : GENDERS.find((g) => g[0] === r.caregiver_gender)?.[1]}</Row>
            <Row label="Languages">{r.languages}</Row>
            <Row label="Experience wanted">{r.experience}</Row>
            <Row label="Budget">{r.budget}</Row>
            <Row label="Care needs">{r.care_needs}</Row>
            <Row label="Anything else">{r.other}</Row>
          </dl>
        </Panel>

        <Panel title="Quote">
          <div className="flex flex-col gap-4">
            {quotes?.length ? (
              <ul className="flex flex-col gap-2">
                {quotes.map((q) => (
                  <li key={q.id}>
                    <Link href={`/admin/quotes/${q.id}`} className="font-bold underline underline-offset-4">
                      {q.title}
                    </Link>
                    {` · ${formatNaira(q.price_kobo)} · ${QUOTE_STATUS_LABEL[quoteShownStatus(q, today)]}`}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No quote yet.</p>
            )}
            {isAdmin ? (
              ["new", "under_review", "declined"].includes(r.status) && (
                <Link href={`/admin/quotes/new?care=${r.id}`} className={`${primaryButton} self-start`}>
                  {quotes?.length ? "Write another quote" : "Write a quote from this request"}
                </Link>
              )
            ) : (
              <p className="text-muted-foreground">An admin writes and sends the quote.</p>
            )}
          </div>
        </Panel>

        <Panel title="Change the status">
          <CustomCareStatusForm id={r.id} current={r.status} />
        </Panel>

        <Panel title="Team">
          <CustomCareDetailsForm
            id={r.id}
            staff={(staff ?? []).map((s) => ({ id: s.id, name: s.full_name || "Staff member" }))}
            initial={{ ownerId: r.owner_id ?? "", staffNote: r.staff_note }}
          />
        </Panel>
      </div>
    </>
  )
}
