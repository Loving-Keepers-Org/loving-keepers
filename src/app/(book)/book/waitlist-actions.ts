"use server"

import { withinNigeriaBounds } from "@/lib/address/suggest"
import { kickOutbox } from "@/lib/notify/outbox"
import { normalisePhone } from "@/lib/phone"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { careWaitlistSchema, type CareWaitlistInput } from "@/lib/validation/care-waitlist"

export type CareWaitlistResult = { ok: true; again: boolean } | { ok: false; message?: string; fieldErrors?: Record<string, string> }

const FAILED = { ok: false as const, message: "That did not send. Check your connection and try again." }

/**
 * Adds a family to the waitlist for an LGA we don't cover yet, or updates their entry for that
 * state. The LGA opening (by hand or by itself) emails them. Visitors may not be signed in, so this writes with the service role after its own checks.
 */
export async function joinCareWaitlist(input: CareWaitlistInput): Promise<CareWaitlistResult> {
  const parsed = careWaitlistSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message
    return { ok: false, fieldErrors }
  }
  const d = parsed.data
  if (d.website) return { ok: true, again: false }

  const wait = await overLimit([{ name: "careWaitlistIp", key: await clientIp() }])
  if (wait) return { ok: false, message: waitMessage(wait) }

  try {
    const db = createAdminClient()
    const email = d.email.trim().toLowerCase()
    const { data: area } = await db.from("service_areas").select("id, name, state, active").eq("id", d.areaId).maybeSingle()
    if (!area?.state) return { ok: false, fieldErrors: { areaId: "Choose the local government area" } }
    if (area.active) return { ok: false, message: `Good news: we already arrange care in ${area.name}. Carry on with your request.` }
    const [{ data: service }, { data: existing }] = await Promise.all([
      d.serviceCode ? db.from("services").select("code").eq("code", d.serviceCode).eq("active", true).maybeSingle() : Promise.resolve({ data: null }),
      db.from("care_waitlist").select("id, status").eq("email", email).eq("state", area.state).maybeSingle(),
    ])
    const row = {
      full_name: d.fullName,
      email,
      phone: d.phone ? normalisePhone(d.phone) : null,
      state: area.state,
      area: area.name,
      area_id: area.id,
      service_code: service?.code ?? null,
      ...(withinNigeriaBounds(d.lat, d.lng) ? { lat: d.lat, lng: d.lng } : { lat: null, lng: null }),
      consented_at: new Date().toISOString(),
      // Joining again after being told about an area puts them back on the list.
      status: "waiting" as const,
    }
    const { data: saved, error } = existing
      ? await db.from("care_waitlist").update(row).eq("id", existing.id).select("id").single()
      : await db.from("care_waitlist").insert(row).select("id").single()
    if (error || !saved) return FAILED

    if (!existing) {
      await db.from("notifications").insert({
        profile_id: null,
        channel: "email",
        template: "care_waitlist_joined",
        payload: { to_first: d.fullName.split(/\s+/)[0], area: `${area.name}, ${area.state}` },
        to_address: email,
        dedupe_key: `care_waitlist_joined:${saved.id}`,
      })
      kickOutbox()
    }
    return { ok: true, again: !!existing }
  } catch {
    return FAILED
  }
}
