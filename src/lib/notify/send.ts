import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSmsProvider } from "@/lib/sms"
import { emailConfigured, sendEmail } from "./email"

export type Delivery = { channel: "email" | "sms"; to: string; who: string; ok: boolean; error?: string }

/**
 * Sends one message and records it in `notifications` (service role). Never throws: an alert that
 * fails to send must not stop the others, and the failure is shown to coordinators.
 */
export async function deliver(input: {
  channel: "email" | "sms"
  to: string
  who: string
  template: string
  profileId?: string | null
  subject?: string
  text: string
  labels?: Record<string, string>
}): Promise<Delivery> {
  let ok = false
  let error: string | undefined
  let providerRef: string | undefined
  try {
    if (input.channel === "email") {
      if (!emailConfigured()) throw new Error("Email is not set up")
      providerRef = (await sendEmail({ to: input.to, subject: input.subject ?? "Loving Keepers", text: input.text, labels: input.labels })).providerRef
    } else {
      if (!process.env.SMS_PROVIDER || process.env.SMS_PROVIDER === "none") throw new Error("SMS is not set up")
      providerRef = (await getSmsProvider().send({ to: input.to, message: input.text })).providerRef
    }
    ok = true
  } catch (e) {
    error = (e instanceof Error ? e.message : String(e)).slice(0, 300)
  }
  try {
    await createAdminClient()
      .from("notifications")
      .insert({
        profile_id: input.profileId ?? null,
        channel: input.channel,
        template: input.template,
        payload: { to: input.to, who: input.who, subject: input.subject ?? null },
        status: ok ? "sent" : "failed",
        provider_ref: providerRef ?? null,
        error: error ?? null,
        sent_at: ok ? new Date().toISOString() : null,
      })
  } catch {
    // Recording is best effort; the delivery result still goes back to the caller.
  }
  return { channel: input.channel, to: input.to, who: input.who, ok, error }
}
