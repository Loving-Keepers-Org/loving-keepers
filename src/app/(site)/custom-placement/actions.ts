"use server"

import { normalisePhone } from "@/lib/phone"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { currentProfileId, sendToInbox } from "@/lib/support/inbox"
import { ARRANGEMENTS, placementSchema, type PlacementInput } from "@/lib/validation/placement"

export type PlacementResult = { ok: true; firstName: string } | { ok: false; message?: string; fieldErrors?: Record<string, string> }

const FAILED = { ok: false as const, message: "Your enquiry did not send. Check your connection and try again." }
const RELOCATION = { yes: "Yes", no: "No", not_sure: "Not sure yet" } as const

/** Sends a custom placement enquiry to the admin Inbox, where the team reviews and tracks it. */
export async function sendPlacementEnquiry(input: PlacementInput): Promise<PlacementResult> {
  const parsed = placementSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message
    return { ok: false, fieldErrors }
  }
  const d = parsed.data
  const firstName = d.fullName.split(/\s+/)[0]
  if (d.website) return { ok: true, firstName }

  const ip = await clientIp()
  const wait = await overLimit([
    { name: "supportStartIp", key: ip },
    { name: "supportIp", key: ip },
  ])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const line = (label: string, value: string) => (value ? `${label}: ${value}` : null)
  const body = [
    "Custom placement enquiry",
    `From: ${d.fullName} <${d.email}>, ${normalisePhone(d.phone)}`,
    line("Family location", d.familyLocation),
    line("Assignment location", d.assignmentLocation),
    line("Type of caregiver", d.caregiverType),
    line("Arrangement", d.arrangements.map((a) => ARRANGEMENTS[a]).join(", ")),
    line("Relocation needed", RELOCATION[d.relocation]),
    line("Hours, schedule and rest days", d.schedule),
    line("Expected start", d.startDate),
    line("Caregivers needed", String(d.caregivers)),
    line("Training or experience required", d.training),
    line("Accommodation", d.accommodation),
    line("Expected salary range", d.salary),
    "",
    `Care needs and duties: ${d.careNeeds}`,
    d.other ? `\nOther requirements: ${d.other}` : null,
  ]
    .filter((l) => l !== null)
    .join("\n")

  try {
    const profileId = await currentProfileId()
    const conversationId = await sendToInbox({
      profileId,
      guestToken: d.guestToken,
      name: d.fullName,
      email: d.email,
      topic: "booking",
      startedOn: "/custom-placement",
      body,
      note: `Thank you, ${firstName}. This is an enquiry and does not confirm a placement. Our team will review your requirements and contact you about the next steps.`,
      ack: { template: "placement_enquiry_received", payload: {} },
    })
    if (!conversationId) return FAILED
    // The tracked record for Admin, Placements. The enquiry already reached the Inbox, so a failure
    // here is not shown to the family; the team can still see it there.
    await createAdminClient()
      .from("placement_enquiries")
      .insert({
        conversation_id: conversationId,
        profile_id: profileId,
        full_name: d.fullName,
        email: d.email,
        phone: normalisePhone(d.phone) ?? d.phone,
        family_location: d.familyLocation,
        assignment_location: d.assignmentLocation,
        caregiver_type: d.caregiverType,
        care_needs: d.careNeeds,
        arrangements: d.arrangements,
        relocation: d.relocation,
        schedule: d.schedule,
        start_wanted: d.startDate,
        training: d.training,
        accommodation: d.accommodation,
        salary: d.salary,
        caregivers_needed: d.caregivers,
        other: d.other,
      })
      .then(({ error }) => {
        if (error) console.error("placement enquiry not tracked", error.code)
      })
    return { ok: true, firstName }
  } catch {
    return FAILED
  }
}
