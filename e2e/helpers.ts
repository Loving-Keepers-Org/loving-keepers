import { createHmac } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

// Helpers for the booking journey: users made with the service role, real two-step codes, cleanup.

export const env = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  paystack: process.env.PAYSTACK_SECRET_KEY ?? "",
}

export function journeyReady(): string | null {
  if (!env.url || !env.anon || !env.service) return "needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY"
  if (!env.paystack.startsWith("sk_test_")) return "needs a Paystack TEST secret key (sk_test_...) in PAYSTACK_SECRET_KEY; it never runs with live keys"
  return null
}

export const admin = () => createClient(env.url, env.service, { auth: { persistSession: false, autoRefreshToken: false } })

/** RFC 6238 code, the same one an authenticator app shows. */
export function totp(base32: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = ""
  for (const ch of base32.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0")
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)))
  const h = createHmac("sha1", key).update(counter).digest()
  const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}

export async function makeUser(db: SupabaseClient, email: string, password: string, meta: Record<string, string>) {
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta })
  if (error || !data.user) throw new Error(`create ${email}: ${error?.message}`)
  const { data: profile } = await db.from("profiles").select("id").eq("user_id", data.user.id).single()
  return { userId: data.user.id, profileId: profile!.id as string }
}

/** A coordinator session at aal2, made through the same two-step sign-in staff use. */
export async function coordinatorClient(email: string, password: string) {
  const c = createClient(env.url, env.anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`coordinator sign-in: ${error.message}`)
  const { data: factor, error: enrolError } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "e2e" })
  if (enrolError || !factor) throw new Error(`enrol: ${enrolError?.message}`)
  const { error: verifyError } = await c.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) })
  if (verifyError) throw new Error(`two-step: ${verifyError.message}`)
  return c
}

/** A Paystack TEST subaccount for the caregiver (Paystack's test bank details). */
export async function testSubaccount(name: string): Promise<string> {
  if (process.env.E2E_PAYSTACK_SUBACCOUNT) return process.env.E2E_PAYSTACK_SUBACCOUNT
  const res = await fetch("https://api.paystack.co/subaccount", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.paystack}`, "Content-Type": "application/json" },
    body: JSON.stringify({ business_name: name, settlement_bank: "057", account_number: "0000000000", percentage_charge: 0 }),
  })
  const body = (await res.json()) as { status: boolean; message: string; data?: { subaccount_code: string } }
  if (!body.status || !body.data) throw new Error(`Paystack subaccount: ${body.message}. Set E2E_PAYSTACK_SUBACCOUNT to an existing test subaccount.`)
  return body.data.subaccount_code
}

/** Removes everything the journey made, children first. */
export async function cleanUp(db: SupabaseClient, ids: { userIds: string[]; profileIds: string[]; caregiverId?: string }) {
  const { data: bookings } = await db.from("bookings").select("id, request_id").in("family_profile_id", ids.profileIds)
  const bookingIds = (bookings ?? []).map((b) => b.id)
  const { data: payments } = await db.from("payments").select("id").in("booking_id", bookingIds.length ? bookingIds : ["00000000-0000-0000-0000-000000000000"])
  const paymentIds = (payments ?? []).map((p) => p.id)
  const none = ["00000000-0000-0000-0000-000000000000"]
  await db.from("notifications").delete().in("profile_id", ids.profileIds)
  await db.from("refunds").delete().in("payment_id", paymentIds.length ? paymentIds : none)
  await db.from("payouts").delete().in("booking_id", bookingIds.length ? bookingIds : none)
  await db.from("payments").delete().in("id", paymentIds.length ? paymentIds : none)
  await db.from("reconciliation_flags").delete().in("booking_id", bookingIds.length ? bookingIds : none)
  await db.from("visits").delete().in("booking_id", bookingIds.length ? bookingIds : none)
  await db.from("offers").delete().in("booking_id", bookingIds.length ? bookingIds : none)
  await db.from("issues").delete().in("booking_id", bookingIds.length ? bookingIds : none)
  await db.from("bookings").delete().in("id", bookingIds.length ? bookingIds : none)
  const { data: requests } = await db.from("booking_requests").select("id").in("family_profile_id", ids.profileIds)
  const requestIds = (requests ?? []).map((r) => r.id)
  await db.from("shortlists").delete().in("request_id", requestIds.length ? requestIds : none)
  await db.from("booking_requests").delete().in("id", requestIds.length ? requestIds : none)
  await db.from("consents").delete().in("profile_id", ids.profileIds)
  await db.from("care_recipients").delete().in("family_profile_id", ids.profileIds)
  for (const u of ids.userIds) await db.auth.admin.deleteUser(u)
}
