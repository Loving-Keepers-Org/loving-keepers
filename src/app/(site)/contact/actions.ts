"use server"

import { normalisePhone } from "@/lib/phone"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { currentProfileId, sendToInbox } from "@/lib/support/inbox"
import { CONTACT_REASONS, contactSchema, type ContactInput } from "@/lib/validation/contact"

export type ContactResult = { ok: true; firstName: string } | { ok: false; message?: string; fieldErrors?: Record<string, string> }

const FAILED = { ok: false as const, message: "Your message did not send. Check your connection and try again." }

/**
 * Sends a contact form message to the team. It becomes a help chat conversation, so it shows in the
 * admin Inbox, emails the coordinators, and the reply reaches the sender by email (and in their help
 * chat on this device). Visitors may not be signed in, so this writes with the service role.
 */
export async function sendContact(input: ContactInput): Promise<ContactResult> {
  const parsed = contactSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message
    return { ok: false, fieldErrors }
  }
  const d = parsed.data
  const firstName = d.fullName.split(/\s+/)[0]
  // The hidden field was filled in: a bot. Say thanks and keep nothing.
  if (d.website) return { ok: true, firstName }

  const ip = await clientIp()
  const wait = await overLimit([
    { name: "supportStartIp", key: ip },
    { name: "supportIp", key: ip },
  ])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const reason = CONTACT_REASONS[d.reason]
  const phone = d.phone ? normalisePhone(d.phone) : null
  const body = [
    `Contact form: ${reason.label}`,
    `From: ${d.fullName} <${d.email}>`,
    phone ? `Phone: ${phone}` : null,
    d.location ? `Location: ${d.location}` : null,
    "",
    d.message,
  ]
    .filter((l) => l !== null)
    .join("\n")

  try {
    const sent = await sendToInbox({
      profileId: await currentProfileId(),
      guestToken: d.guestToken,
      name: d.fullName,
      email: d.email,
      topic: reason.topic,
      startedOn: "/contact",
      body,
      note: `Thank you for contacting Loving Keepers, ${firstName}. Our team will review your message and reply by email to ${d.email}.`,
      ack: { template: "contact_received", payload: { reason: reason.about } },
    })
    return sent ? { ok: true, firstName } : FAILED
  } catch {
    return FAILED
  }
}
