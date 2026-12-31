"use server"

import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { currentProfileId, sendToInbox } from "@/lib/support/inbox"
import { AGE_BAND_LABEL } from "@/lib/validation/caregiver"
import {
  ARRANGEMENTS,
  CONTACT_METHODS,
  DURATIONS,
  GENDERS,
  RECIPIENTS,
  customCareRow,
  customCareSchema,
  isScheduled,
  type CustomCareInput,
} from "@/lib/validation/custom-care"
import { WEEKDAY_SHORT, weekdaysLabel } from "@/lib/validation/quote"

export type CustomCareResult = { ok: true; firstName: string } | { ok: false; message?: string; fieldErrors?: Record<string, string> }

const FAILED = { ok: false as const, message: "Your request did not send. Check your connection and try again." }
const label = <T extends readonly (readonly [string, string, ...string[]])[]>(list: T, code: string) => list.find((x) => x[0] === code)?.[1] ?? code

/**
 * Sends a Build your care request to the admin Inbox, where the team replies, and keeps it in
 * Admin, Custom care, where a coordinator writes the quote.
 */
export async function sendCustomCareRequest(input: CustomCareInput): Promise<CustomCareResult> {
  const parsed = customCareSchema.safeParse(input)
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

  const db = createAdminClient()
  // Only services on offer, and single services: a care package is chosen by its services.
  const { data: offered, error: offerError } = await db.from("services").select("code, name").eq("active", true).is("components", null)
  if (offerError || !offered) return FAILED
  const names = new Map(offered.map((s) => [s.code, s.name]))
  const services = d.services.filter((c) => names.has(c))
  if (!services.length) return { ok: false, fieldErrors: { services: "Choose at least one kind of help" } }
  const row = customCareRow({ ...d, services })

  const line = (name: string, value: string | null | undefined) => (value ? `${name}: ${value}` : null)
  const scheduled = isScheduled(d.arrangement)
  const body = [
    "Build your care request",
    `From: ${d.fullName} <${row.email}>, ${row.phone}${d.abroad ? " (lives outside Nigeria)" : ""}`,
    line("Contact by", label(CONTACT_METHODS, d.contactMethod)),
    line("Care for", `${label(RECIPIENTS, d.recipient)}, ${AGE_BAND_LABEL[d.ageBand].toLowerCase()}`),
    line("Where", d.location),
    line("Help needed", services.map((c) => names.get(c)).join(", ")),
    line("Arrangement", label(ARRANGEMENTS, d.arrangement)),
    scheduled ? line("Days", weekdaysLabel(row.weekdays)) : row.weekdays.length ? line("Days", row.weekdays.map((x) => WEEKDAY_SHORT[x]).join(", ")) : null,
    scheduled ? line("Hours", `${row.hours_per_day} hours a day from ${row.start_time}`) : null,
    line("How long", label(DURATIONS, d.duration)),
    line("Start", d.startOn || "Not set"),
    line("Caregiver", d.caregiverGender === "any" ? "" : label(GENDERS, d.caregiverGender)),
    line("Languages", d.languages),
    line("Experience or training wanted", d.experience),
    line("Budget", d.budget),
    "",
    `Care needs: ${d.careNeeds}`,
    d.other ? `\nAnything else: ${d.other}` : null,
  ]
    .filter((l) => l !== null)
    .join("\n")

  try {
    const profileId = await currentProfileId()
    const conversationId = await sendToInbox({
      profileId,
      guestToken: d.guestToken,
      name: d.fullName,
      email: row.email,
      topic: "booking",
      startedOn: "/build-your-care",
      body,
      note: `Thank you, ${firstName}. A coordinator will review your request and contact you. Nothing is booked or charged until you accept a quote.`,
      ack: { template: "custom_care_received", payload: {} },
    })
    if (!conversationId) return FAILED
    // The tracked record for Admin, Custom care. The request already reached the Inbox, so a failure
    // here is not shown to the family; the team can still see it there.
    const { error } = await db.from("custom_care_requests").insert({ ...row, conversation_id: conversationId, profile_id: profileId })
    if (error) console.error("custom care request not tracked", error.code)
    return { ok: true, firstName }
  } catch {
    return FAILED
  }
}
