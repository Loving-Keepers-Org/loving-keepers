import "server-only"

// Email through Resend's API. Plain text plus a minimal HTML copy; full templates arrive in build step 10.
export type Email = { to: string; subject: string; text: string }

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

export async function sendEmail({ to, subject, text }: Email): Promise<{ providerRef?: string }> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!key || !from) throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM")
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#294451">${text
    .split("\n\n")
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  })
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${body.message ?? "no reason given"}`)
  return { providerRef: body.id }
}
