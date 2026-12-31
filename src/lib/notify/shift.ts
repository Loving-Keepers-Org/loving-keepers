import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/database.types"
import { deliver, type Delivery } from "./send"
import { alertTemplates as templates, type AlertContext } from "./templates"
import { lagosDateTime } from "@/lib/dates"
import { INCIDENT_CATEGORY_LABEL, INCIDENT_TOLD_LABEL, type IncidentInput } from "@/lib/validation/visit-log"

type Client = SupabaseClient<Database>

export type AlertResult = {
  issueId: string
  deliveries: Delivery[]
  emergencyContact: { name: string; phone: string } | null
  coordinatorPhone: string | null
  emergencyNumber: string
}

/**
 * Opens the incident or emergency (the database checks who may) and alerts every active coordinator
 * and admin, plus the recipient's emergency contact. What was and was not delivered is stored on the
 * issue so coordinators can phone anyone the messages missed.
 */
export async function raiseAlert(
  supabase: Client,
  input: { bookingId: string; kind: "incident" | "emergency"; description: string; lat: number | null; lng: number | null },
): Promise<{ ok: true; result: AlertResult } | { ok: false; message: string; field?: string }> {
  const { data: a, error } = await supabase
    .rpc("raise_alert", {
      p_booking_id: input.bookingId,
      p_kind: input.kind,
      p_description: input.description,
      ...(input.lat !== null && input.lng !== null ? { p_lat: input.lat, p_lng: input.lng } : {}),
    })
    .single()
  if (error || !a) {
    if (error?.code === "P0001") return { ok: false, message: error.message, field: error.hint ?? undefined }
    return { ok: false, message: "That did not go through. Call the coordinator, and in danger call 112." }
  }

  const ctx: AlertContext = {
    kind: input.kind,
    raisedByRole: a.raised_by_role as "caregiver" | "family",
    raisedByName: a.raised_by_name,
    recipientFirstName: a.recipient_first_name,
    areaName: a.area_name,
    serviceName: a.service_name,
    caregiverName: a.caregiver_name,
    description: input.description.trim(),
    bookingId: input.bookingId,
    mapLink: input.lat !== null && input.lng !== null ? `https://maps.google.com/?q=${input.lat},${input.lng}` : null,
    coordinatorPhone: a.coordinator_phone,
    emergencyNumber: a.emergency_number,
  }
  const contact = a.emergency_contact_phone ? { name: a.emergency_contact_name || "Emergency contact", phone: a.emergency_contact_phone } : null
  const deliveries = await sendAlerts(a.issue_id, ctx, contact)

  return {
    ok: true,
    result: { issueId: a.issue_id, deliveries, emergencyContact: contact, coordinatorPhone: a.coordinator_phone, emergencyNumber: a.emergency_number },
  }
}

/**
 * Messages every active coordinator and admin (email and text) and, when given, texts the emergency
 * contact. Stores what was and was not delivered on the issue.
 */
async function sendAlerts(issueId: string, ctx: AlertContext, contact: { name: string; phone: string } | null) {
  const db = createAdminClient()
  const { data: staff } = await db.from("profiles").select("id, email, phone").in("role", ["coordinator", "admin"]).eq("status", "active")
  const staffMsg = templates.alertStaff(ctx)
  const sends: Promise<Delivery>[] = []
  for (const s of staff ?? []) {
    if (s.email) sends.push(deliver({ channel: "email", to: s.email, who: "coordinator", template: `alert_${ctx.kind}`, profileId: s.id, subject: staffMsg.subject, text: staffMsg.text }))
    if (s.phone) sends.push(deliver({ channel: "sms", to: s.phone, who: "coordinator", template: `alert_${ctx.kind}`, profileId: s.id, text: staffMsg.sms }))
  }
  if (contact) {
    sends.push(
      deliver({
        channel: "sms",
        to: contact.phone,
        who: `emergency contact (${contact.name})`,
        template: `alert_${ctx.kind}_contact`,
        text: templates.alertEmergencyContact(ctx, contact.name).sms,
      }),
    )
  }
  const deliveries = await Promise.all(sends)
  await db.rpc("record_alerts", {
    p_issue_id: issueId,
    p_alerts: deliveries.map((d) => ({ channel: d.channel, who: d.who, to: d.to, ok: d.ok, error: d.error ?? null })),
  })
  return deliveries
}

/**
 * Files a caregiver's structured incident report (the database checks who may and what is required),
 * then alerts coordinators at once. The emergency contact is texted only when it is serious; the
 * family side always gets a message from the database queue.
 */
export async function fileIncident(
  supabase: Client,
  input: { bookingId: string; visitId: string | null; report: IncidentInput; lat: number | null; lng: number | null },
): Promise<{ ok: true; result: AlertResult } | { ok: false; message: string; field?: string }> {
  const r = input.report
  const { data: a, error } = await supabase
    .rpc("file_incident_report", {
      p_booking_id: input.bookingId,
      p_visit_id: input.visitId as string,
      p_category: r.category,
      p_occurred_at: r.occurredAt,
      p_where: r.where,
      p_what: r.what,
      p_injured: r.injured,
      p_injury_details: r.injuryDetails,
      p_action: r.action,
      p_told: r.told,
      p_witnesses: r.witnesses,
      p_severity: r.severity,
      ...(input.lat !== null && input.lng !== null ? { p_lat: input.lat, p_lng: input.lng } : {}),
    })
    .single()
  if (error || !a) {
    if (error?.code === "P0001") return { ok: false, message: error.message, field: error.hint ?? undefined }
    return { ok: false, message: "That did not go through. Call the coordinator, and in danger call 112." }
  }

  const serious = a.severity === "high" || a.severity === "critical"
  const ctx: AlertContext = {
    kind: "incident",
    raisedByRole: "caregiver",
    raisedByName: a.raised_by_name,
    recipientFirstName: a.recipient_first_name,
    areaName: a.area_name,
    serviceName: a.service_name,
    caregiverName: a.caregiver_name,
    description: [
      `${INCIDENT_CATEGORY_LABEL[r.category]} (${serious ? "serious" : a.severity === "medium" ? "needs attention soon" : "minor"}), ${lagosDateTime(r.occurredAt)}, ${r.where}.`,
      r.what,
      r.injured ? `Hurt: ${r.injuryDetails}` : "Nobody was hurt.",
      `What they did: ${r.action}`,
      r.told.length ? `Told: ${r.told.map((t) => INCIDENT_TOLD_LABEL[t]).join(", ")}.` : "Nobody else told yet.",
      r.witnesses ? `Witnesses: ${r.witnesses}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
    bookingId: input.bookingId,
    mapLink: input.lat !== null && input.lng !== null ? `https://maps.google.com/?q=${input.lat},${input.lng}` : null,
    coordinatorPhone: a.coordinator_phone,
    emergencyNumber: a.emergency_number,
  }
  const contact = serious && a.emergency_contact_phone ? { name: a.emergency_contact_name || "Emergency contact", phone: a.emergency_contact_phone } : null
  const deliveries = await sendAlerts(a.issue_id, ctx, contact)
  return {
    ok: true,
    result: { issueId: a.issue_id, deliveries, emergencyContact: contact, coordinatorPhone: a.coordinator_phone, emergencyNumber: a.emergency_number },
  }
}
