import "server-only"
import { after } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSmsProvider } from "@/lib/sms"
import { emailConfigured, sendEmail } from "./email"
import { render } from "./templates"

/** Texts are only sent when an SMS provider is chosen (SMS_PROVIDER). */
export function smsConfigured(): boolean {
  const p = process.env.SMS_PROVIDER
  return Boolean(p && p !== "none")
}

// Reminders and arrival notices are useless once the moment has passed (for example after an outage).
const EXPIRES_AT_FIELD: Record<string, string> = { reminder_24h: "slot_start", reminder_2h: "slot_start", checked_in: "at" }
const STALE_AFTER_MS: Record<string, number> = { checked_in: 6 * 3600_000 }

type Outcome = { ok: boolean; providerRef?: string; error?: string; retry: boolean }

async function sendOne(row: { channel: string; template: string; payload: unknown; to_address: string | null }): Promise<Outcome> {
  const payload = (row.payload ?? {}) as Record<string, unknown>
  const field = EXPIRES_AT_FIELD[row.template]
  if (field && typeof payload[field] === "string") {
    const t = new Date(payload[field] as string).getTime() + (STALE_AFTER_MS[row.template] ?? 0)
    if (t < Date.now()) return { ok: false, error: "Too late to be useful, not sent", retry: false }
  }
  const msg = render(row.template, payload)
  if (!msg) return { ok: false, error: `No template called ${row.template}`, retry: false }
  if (!row.to_address) return { ok: false, error: "No address", retry: false }
  try {
    if (row.channel === "email") {
      if (!emailConfigured()) return { ok: false, error: "Email is not set up", retry: false }
      const { providerRef } = await sendEmail({ to: row.to_address, subject: msg.subject, text: msg.text })
      return { ok: true, providerRef, retry: false }
    }
    if (row.channel === "sms") {
      if (!smsConfigured()) return { ok: false, error: "SMS is not set up", retry: false }
      const { providerRef } = await getSmsProvider().send({ to: row.to_address, message: msg.sms })
      return { ok: true, providerRef, retry: false }
    }
    return { ok: false, error: `Channel ${row.channel} is not available yet`, retry: false }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), retry: true }
  }
}

/**
 * Sends queued messages until the queue is empty, `max` are sent, or time runs out. Safe to run from
 * several places at once: each message is claimed before it is sent.
 */
export async function dispatchOutbox({ max = 200, deadlineMs = 45_000 }: { max?: number; deadlineMs?: number } = {}) {
  const db = createAdminClient()
  const stop = Date.now() + deadlineMs
  const result = { sent: 0, failed: 0 }
  while (result.sent + result.failed < max && Date.now() < stop) {
    const { data: batch, error } = await db.rpc("claim_notifications", { p_limit: Math.min(25, max - result.sent - result.failed) })
    if (error) throw new Error(`Could not read the outbox: ${error.message}`)
    if (!batch?.length) break
    await Promise.all(
      batch.map(async (row) => {
        const out = await sendOne(row)
        await db.rpc("finish_notification", {
          p_id: row.id,
          p_ok: out.ok,
          p_provider_ref: out.providerRef ?? "",
          p_error: out.error ?? "",
          p_retry: out.retry,
        })
        if (out.ok) result.sent++
        else result.failed++
      }),
    )
  }
  return result
}

/** After the response is sent, deliver whatever the action just queued. The 5-minute job catches anything missed. */
export function kickOutbox() {
  after(async () => {
    try {
      await dispatchOutbox({ max: 50, deadlineMs: 20_000 })
    } catch (e) {
      console.error("Outbox send failed", e instanceof Error ? e.message : e)
    }
  })
}
