import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/database.types"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { deliver, type Delivery } from "./send"
import { templates, type AlertContext } from "./templates"

type Client = SupabaseClient<Database>

/** Tell the caregiver a booking was offered to them. Best effort: the offer is in their inbox regardless. */
export async function notifyNewOffer(bookingId: string): Promise<void> {
  try {
    const db = createAdminClient()
    const { data: b } = await db
      .from("bookings")
      .select(
        "start_at, caregiver_net_kobo, booking_requests(services(name)), care_recipients(service_areas(name)), caregivers(profiles!caregivers_profile_id_fkey(id, full_name, email, phone))",
      )
      .eq("id", bookingId)
      .single()
    const p = b?.caregivers?.profiles
    if (!b || !p) return
    const t = templates.offerNew({
      caregiverFirstName: p.full_name.split(" ")[0],
      serviceName: b.booking_requests?.services?.name ?? "Care",
      areaName: b.care_recipients?.service_areas?.name ?? null,
      startText: lagosDateTime(b.start_at),
      payText: formatNaira(b.caregiver_net_kobo),
    })
    const sends: Promise<Delivery>[] = []
    if (p.email) sends.push(deliver({ channel: "email", to: p.email, who: "caregiver", template: "offer_new", profileId: p.id, subject: t.subject, text: t.text }))
    if (p.phone) sends.push(deliver({ channel: "sms", to: p.phone, who: "caregiver", template: "offer_new", profileId: p.id, text: t.sms }))
    await Promise.all(sends)
  } catch (e) {
    console.error("Offer notice failed", e instanceof Error ? e.message : e)
  }
}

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

  const db = createAdminClient()
  const { data: staff } = await db.from("profiles").select("id, email, phone").in("role", ["coordinator", "admin"]).eq("status", "active")
  const staffMsg = templates.alertStaff(ctx)
  const sends: Promise<Delivery>[] = []
  for (const s of staff ?? []) {
    if (s.email) sends.push(deliver({ channel: "email", to: s.email, who: "coordinator", template: `alert_${input.kind}`, profileId: s.id, subject: staffMsg.subject, text: staffMsg.text }))
    if (s.phone) sends.push(deliver({ channel: "sms", to: s.phone, who: "coordinator", template: `alert_${input.kind}`, profileId: s.id, text: staffMsg.sms }))
  }
  const contact = a.emergency_contact_phone ? { name: a.emergency_contact_name || "Emergency contact", phone: a.emergency_contact_phone } : null
  if (contact) {
    sends.push(
      deliver({
        channel: "sms",
        to: contact.phone,
        who: `emergency contact (${contact.name})`,
        template: `alert_${input.kind}_contact`,
        text: templates.alertEmergencyContact(ctx, contact.name).sms,
      }),
    )
  }
  const deliveries = await Promise.all(sends)
  await db.rpc("record_alerts", {
    p_issue_id: a.issue_id,
    p_alerts: deliveries.map((d) => ({ channel: d.channel, who: d.who, to: d.to, ok: d.ok, error: d.error ?? null })),
  })

  return {
    ok: true,
    result: { issueId: a.issue_id, deliveries, emergencyContact: contact, coordinatorPhone: a.coordinator_phone, emergencyNumber: a.emergency_number },
  }
}
