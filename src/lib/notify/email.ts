import "server-only"
import { renderEmailHtml, textFooter } from "./layout"

// Email through Resend's API: the plain text as written in the templates, plus the branded HTML copy
// made from it (./layout).
export type Email = {
  to: string
  subject: string
  text: string
  /** Button words for particular links, when the address alone does not say what the button does. */
  labels?: Record<string, string>
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

export async function sendEmail({ to, subject, text, labels }: Email): Promise<{ providerRef?: string }> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!key || !from) throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM")
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text: `${text.trim()}\n\n--\n${textFooter()}`,
      html: renderEmailHtml(subject, text, labels),
    }),
  })
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${body.message ?? "no reason given"}`)
  return { providerRef: body.id }
}
