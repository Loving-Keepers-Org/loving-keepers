"use server"

import { kickOutbox } from "@/lib/notify/outbox"
import { normalisePhone } from "@/lib/phone"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { waitlistSchema, type WaitlistInput } from "@/lib/validation/waitlist"

export type JoinResult = { ok: true; again: boolean; firstName: string } | { ok: false; message?: string; fieldErrors?: Record<string, string> }

const FAILED = { ok: false as const, message: "That did not send. Check your connection and try again." }

/**
 * Adds a caregiver to the waitlist, or updates their details if the phone number is already on it.
 * Visitors are not signed in, so this writes with the service role after its own checks.
 */
export async function joinWaitlist(input: WaitlistInput): Promise<JoinResult> {
  const parsed = waitlistSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message
    return { ok: false, fieldErrors }
  }
  const d = parsed.data
  const firstName = d.fullName.split(/\s+/)[0]
  // The hidden field was filled in: a bot. Say thanks and keep nothing.
  if (d.website) return { ok: true, again: false, firstName }

  const wait = await overLimit([{ name: "waitlistIp", key: await clientIp() }])
  if (wait) return { ok: false, message: waitMessage(wait) }

  try {
    const db = createAdminClient()
    const phone = normalisePhone(d.phone)!
    const [{ data: offered }, { data: existing }] = await Promise.all([
      db.from("services").select("code").eq("active", true).is("components", null),
      db.from("caregiver_waitlist").select("id").eq("phone", phone).maybeSingle(),
    ])
    const known = new Set((offered ?? []).map((s) => s.code))
    const services = d.services.filter((s) => known.has(s))
    if (!services.length) return { ok: false, fieldErrors: { services: "Choose at least one kind of care" } }

    const row = {
      full_name: d.fullName,
      phone,
      whatsapp: d.whatsapp,
      email: d.email || null,
      state: d.state,
      area: d.area,
      services,
      experience: d.experience,
      availability: d.availability,
      caregiver_certificate: d.caregiverCertificate,
      bls_certificate: d.blsCertificate,
      police_certificate: d.policeCertificate,
      note: d.note || null,
      consented_at: new Date().toISOString(),
    }
    const { error } = existing
      ? await db.from("caregiver_waitlist").update(row).eq("id", existing.id)
      : await db.from("caregiver_waitlist").insert({ ...row, source: d.source?.replace(/[^\w.-]/g, "").slice(0, 80) || null })
    if (error) return FAILED

    // A confirmation by email, once per person.
    if (d.email && !existing) {
      await db.from("notifications").insert({
        profile_id: null,
        channel: "email",
        template: "waitlist_joined",
        payload: { to_first: firstName, state: d.state },
        to_address: d.email,
        dedupe_key: `waitlist_joined:${phone}`,
      })
      kickOutbox()
    }
    return { ok: true, again: !!existing, firstName }
  } catch {
    return FAILED
  }
}
