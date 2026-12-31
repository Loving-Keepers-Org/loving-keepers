import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { PlacementDetailsForm, PlacementPaymentForm, PlacementStatusForm } from "@/components/admin/placement-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { ARRANGEMENT_LABEL, PLACEMENT_STATUS_HINT, PLACEMENT_STATUS_LABEL, RELOCATION_LABEL, placementStale } from "@/lib/admin/placements"
import { requireArea } from "@/lib/auth/session"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { PLACEMENT_FEE_KIND_LABEL, isPlacementFeeKind, readPlacementFees } from "@/lib/placement-fee"
import { createClient } from "@/lib/supabase/server"

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
import { lagosToday } from "@/lib/validation/quote"

export const metadata: Metadata = { title: "Placement enquiry | Loving Keepers admin" }

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === "" || children === null || children === undefined) return null
  return (
    <>
      <dt className="font-bold">{label}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </>
  )
}

export default async function PlacementPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const { data: e } = await supabase.from("placement_enquiries").select("*").eq("id", id).maybeSingle()
  if (!e) notFound()
  const [{ data: events }, { data: staff }] = await Promise.all([
    supabase.from("placement_events").select("id, from_status, to_status, note, by_profile_id, created_at").eq("enquiry_id", e.id).order("created_at"),
    supabase.from("profiles").select("id, full_name").in("role", ["coordinator", "admin"]).eq("status", "active").order("full_name"),
  ])
  const byIds = [...new Set((events ?? []).map((x) => x.by_profile_id).filter((x): x is string => !!x))]
  const { data: people } = byIds.length ? await supabase.from("profiles").select("id, full_name").in("id", byIds) : { data: [] as { id: string; full_name: string }[] }
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.full_name]))
  const stale = placementStale(e.status, e.status_changed_at)
  const { data: feeSettings } = await supabase.from("settings").select("key, value").in("key", ["placement_fees_kobo", "placement_guarantee_days"])
  const fees = readPlacementFees(feeSettings?.find((x) => x.key === "placement_fees_kobo")?.value)
  const guaranteeDays = Number(feeSettings?.find((x) => x.key === "placement_guarantee_days")?.value ?? 60)
  const { data: payments } = await supabase.from("placement_payments").select("paystack_reference, status").eq("enquiry_id", e.id)
  const paidRef = payments?.find((x) => x.status === "paid")?.paystack_reference ?? ""
  const failed = payments?.filter((x) => x.status === "failed").length ?? 0
  const payLink = e.payment_token ? `${SITE_URL}/placement/pay/${e.payment_token}` : null

  return (
    <>
      <AdminNav current="placements" />
      <Link href="/admin/placements" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to placements
      </Link>
      <h1 className="mt-2 text-3xl">{e.full_name}</h1>
      <p className="mt-2 text-lg">
        <span className="font-bold">{PLACEMENT_STATUS_LABEL[e.status]}</span> since {lagosDateTime(e.status_changed_at)} · sent {lagosDateTime(e.created_at)}
        {stale && <span className="ml-2 rounded-full bg-destructive px-2.5 py-0.5 text-sm font-bold text-white">Needs attention</span>}
      </p>
      <p className="mt-1 text-muted-foreground">
        {PLACEMENT_STATUS_HINT[e.status]}
        {e.status === "closed" && e.closed_reason ? ` ${e.closed_reason}` : ""}
      </p>

      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Contact">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
            <Row label="Email">
              {e.email && (
                <a href={`mailto:${e.email}`} className="underline underline-offset-4">
                  {e.email}
                </a>
              )}
            </Row>
            <Row label="Phone">
              {e.phone && (
                <a href={`tel:${e.phone}`} className="underline underline-offset-4">
                  {e.phone}
                </a>
              )}
            </Row>
            <Row label="Messages">
              {e.conversation_id ? (
                <Link href={`/admin/inbox/${e.conversation_id}`} className="font-bold underline underline-offset-4">
                  Open the Inbox conversation to reply
                </Link>
              ) : (
                "No conversation"
              )}
            </Row>
          </dl>
        </Panel>

        <Panel title="Change the status">
          <PlacementStatusForm id={e.id} current={e.status} />
        </Panel>

        <Panel title="What they need">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
            <Row label="Family location">{e.family_location}</Row>
            <Row label="Assignment location">{e.assignment_location}</Row>
            <Row label="Type of caregiver">{e.caregiver_type}</Row>
            <Row label="Arrangement">{e.arrangements.map((a) => ARRANGEMENT_LABEL[a] ?? a).join(", ")}</Row>
            <Row label="Relocation needed">{e.relocation ? RELOCATION_LABEL[e.relocation] : ""}</Row>
            <Row label="Hours, schedule and rest days">{e.schedule}</Row>
            <Row label="Expected start">{e.start_wanted}</Row>
            <Row label="Caregivers needed">{String(e.caregivers_needed)}</Row>
            <Row label="Training or experience">{e.training}</Row>
            <Row label="Accommodation">{e.accommodation}</Row>
            <Row label="Expected salary">{e.salary}</Row>
            <Row label="Care needs and duties">{e.care_needs}</Row>
            <Row label="Other requirements">{e.other}</Row>
          </dl>
        </Panel>

        <Panel title="Placement fee">
          {e.paid_at ? (
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_1fr]">
              <Row label="Paid">
                {formatNaira(e.fee_kobo ?? 0)} on {lagosDateTime(e.paid_at)}
              </Row>
              <Row label="Kind">
                {isPlacementFeeKind(e.fee_kind) ? PLACEMENT_FEE_KIND_LABEL[e.fee_kind] : ""}
                {e.fee_urgent ? ", urgent" : ""}
                {(e.fee_caregivers ?? 1) > 1 ? `, ${e.fee_caregivers} caregivers` : ""}
              </Row>
              <Row label="Paystack reference">{paidRef}</Row>
              <Row label="Free replacement until">{e.guarantee_until ? lagosDate(`${e.guarantee_until}T12:00:00+01:00`) : ""}</Row>
            </dl>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-muted-foreground">
                The family pays the full fee once they have chosen a caregiver from the candidates shared, before the caregiver starts. Free replacement within{" "}
                {guaranteeDays} days of the start date; no cash refund once placed.
              </p>
              {e.payment_requested_at && e.fee_kobo !== null && (
                <p>
                  Payment link for <span className="font-bold">{formatNaira(e.fee_kobo)}</span> emailed {lagosDateTime(e.payment_requested_at)}. Not paid yet.
                  {payLink && (
                    <span className="block break-all text-base text-muted-foreground">
                      Link: {payLink}
                    </span>
                  )}
                </p>
              )}
              {e.status === "candidates_shared" ? (
                <PlacementPaymentForm
                  id={e.id}
                  fees={fees}
                  today={lagosToday()}
                  resend={!!e.payment_requested_at}
                  initial={{
                    kind: isPlacementFeeKind(e.fee_kind) ? e.fee_kind : e.arrangements.includes("live_in") ? "live_in" : "",
                    urgent: e.fee_urgent,
                    caregivers: e.fee_caregivers ?? e.caregivers_needed,
                    startOn: e.start_on ?? "",
                  }}
                />
              ) : (
                <p>Move the enquiry to &ldquo;{PLACEMENT_STATUS_LABEL.candidates_shared}&rdquo; once the family is choosing, then ask for payment here.</p>
              )}
              {!!failed && <p className="text-base text-muted-foreground">{failed} payment attempt{failed === 1 ? "" : "s"} did not go through.</p>}
            </div>
          )}
        </Panel>

        <Panel title="Placement details">
          <PlacementDetailsForm
            id={e.id}
            today={lagosToday()}
            staff={(staff ?? []).map((s) => ({ id: s.id, name: s.full_name || "Staff member" }))}
            initial={{
              ownerId: e.owner_id ?? "",
              startOn: e.start_on ?? "",
              followUpUntil: e.follow_up_until ?? "",
              staffNote: e.staff_note,
            }}
          />
        </Panel>

        <Panel title="History">
          <ol className="flex flex-col gap-3">
            {(events ?? []).map((ev) => (
              <li key={ev.id} className="border-l-2 border-line pl-4">
                <p>
                  <span className="font-bold">{PLACEMENT_STATUS_LABEL[ev.to_status]}</span>
                  {ev.from_status ? ` (from ${PLACEMENT_STATUS_LABEL[ev.from_status].toLowerCase()})` : ""}
                </p>
                {ev.note && <p className="whitespace-pre-line">{ev.note}</p>}
                <p className="text-base text-muted-foreground">
                  {lagosDateTime(ev.created_at)}
                  {ev.by_profile_id ? ` · ${nameOf.get(ev.by_profile_id) ?? "Staff"}` : " · from the website"}
                </p>
              </li>
            ))}
          </ol>
          {e.start_on && <p className="mt-4 text-muted-foreground">Caregiver starts {lagosDate(`${e.start_on}T12:00:00+01:00`)}.</p>}
        </Panel>
      </div>
    </>
  )
}
