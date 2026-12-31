import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { IssueUpdateForm } from "@/components/admin/issue-controls"
import { ResolveIssueForm } from "@/components/admin/money-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { IncidentReportView } from "@/components/shift/visit-record"
import { ISSUE_SEVERITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL } from "@/lib/admin/issues"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { BOOKING_STATUS_LABEL } from "@/lib/family/booking"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Issue | Loving Keepers admin" }

const ROLE_LABEL = { family: "family", caregiver: "caregiver", coordinator: "coordinator", admin: "admin" } as const

export default async function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const [{ data: i }, { data: staff }] = await Promise.all([
    supabase
      .from("issues")
      .select(
        "*, owner:profiles!issues_owner_id_fkey(id, full_name), raiser:profiles!issues_raised_by_fkey(full_name, role, phone), bookings(id, status, start_at, care_recipients(name), caregivers(profiles!caregivers_profile_id_fkey(full_name, phone)))",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("profiles").select("id, full_name").in("role", ["coordinator", "admin"]).eq("status", "active").order("full_name"),
  ])
  if (!i) notFound()
  const { data: report } = await supabase
    .from("incident_reports")
    .select("issue_id, visit_id, category, occurred_at, location, what_happened, injured, injury_details, action_taken, told, witnesses, created_at")
    .eq("issue_id", id)
    .maybeSingle()
  const closed = i.status === "resolved" || i.status === "closed"
  const alerts = (Array.isArray(i.alerts) ? i.alerts : []) as { who: string; channel: string; to: string; ok: boolean }[]

  return (
    <>
      <AdminNav current="issues" />
      <Link href="/admin/issues" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to issues
      </Link>
      <h1 className="mt-2 text-3xl">
        {ISSUE_TYPE_LABEL[i.type]}
        {i.bookings?.care_recipients?.name ? ` for ${i.bookings.care_recipients.name}` : ""}
      </h1>
      <p className={`mt-2 text-lg ${i.type === "emergency" && !closed ? "font-bold text-destructive" : ""}`}>
        {ISSUE_STATUS_LABEL[i.status]}, {ISSUE_SEVERITY_LABEL[i.severity].toLowerCase()} severity
      </p>

      <div className="mt-8 flex flex-col gap-8">
        <Panel title={report ? "Incident report" : "What was reported"}>
          {report ? <IncidentReportView report={report} /> : <p className="whitespace-pre-wrap">{i.description}</p>}
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <dt className="font-bold">Raised</dt>
            <dd>
              {lagosDateTime(i.created_at)} by {i.raiser?.full_name ?? "someone"}
              {i.raiser?.role ? ` (${ROLE_LABEL[i.raiser.role]})` : ""}
              {i.raiser?.phone ? ` · ${i.raiser.phone}` : ""}
            </dd>
            {i.disputed_kobo > 0 && (
              <>
                <dt className="font-bold">Disputed</dt>
                <dd>{formatNaira(i.disputed_kobo)}, held from the payout until this is decided</dd>
              </>
            )}
            {i.bookings && (
              <>
                <dt className="font-bold">Booking</dt>
                <dd>
                  <Link href={`/admin/bookings/${i.bookings.id}`} className="underline underline-offset-4">
                    {lagosDateTime(i.bookings.start_at)}, {BOOKING_STATUS_LABEL[i.bookings.status].toLowerCase()}
                  </Link>
                  {i.bookings.caregivers?.profiles?.full_name
                    ? ` · caregiver ${i.bookings.caregivers.profiles.full_name}${i.bookings.caregivers.profiles.phone ? `, ${i.bookings.caregivers.profiles.phone}` : ""}`
                    : ""}
                </dd>
              </>
            )}
            {i.lat !== null && i.lng !== null && (
              <>
                <dt className="font-bold">Location</dt>
                <dd>
                  <a
                    href={`https://maps.google.com/?q=${i.lat},${i.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    Where it was raised
                  </a>
                </dd>
              </>
            )}
            {alerts.length > 0 && (
              <>
                <dt className="font-bold">Alerts</dt>
                <dd>
                  {alerts.map((a, n) => (
                    <span key={n} className="block">
                      {a.who} by {a.channel} ({a.to}): {a.ok ? "delivered" : "not delivered, phone them"}
                    </span>
                  ))}
                </dd>
              </>
            )}
            <dt className="font-bold">Owner</dt>
            <dd>{i.owner?.full_name ?? "No owner yet"}</dd>
          </dl>
        </Panel>

        <Panel title="Notes">
          {i.notes ? <p className="mb-6 whitespace-pre-wrap">{i.notes}</p> : <p className="mb-6 text-muted-foreground">No notes yet.</p>}
          <IssueUpdateForm
            issueId={i.id}
            ownerId={i.owner?.id ?? null}
            severity={i.severity}
            investigating={i.status === "investigating"}
            closed={closed}
            staff={(staff ?? []).map((s) => ({ id: s.id, name: s.full_name || "Staff member" }))}
          />
        </Panel>

        <Panel title={closed ? "Outcome" : "Decide and close"}>
          {closed ? (
            <p>
              {i.outcome ?? "No outcome recorded."}
              {i.closed_at ? <span className="block text-base text-muted-foreground">Closed {lagosDateTime(i.closed_at)}</span> : null}
            </p>
          ) : i.booking_id ? (
            <ResolveIssueForm bookingId={i.booking_id} issueId={i.id} disputedKobo={i.disputed_kobo} />
          ) : (
            <p className="text-muted-foreground">This issue is not tied to a booking. Record what happened in the notes.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
