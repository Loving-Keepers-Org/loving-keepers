import { Webhook } from "standardwebhooks"
import { deliver } from "@/lib/notify/send"
import { authEmail } from "@/lib/notify/templates/auth"
import { callbackLink, hasLink, linkOrigin, nextPath } from "@/lib/auth/email-links"

// Supabase Auth "Send Email" hook. Supabase makes the one-time codes and links (and checks them when
// they are used); we write and send the email, in the same layout as every other message.
// Supabase signs each call (Standard Webhooks); unsigned or forged calls are refused.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type HookPayload = {
  user: { email?: string; new_email?: string }
  email_data: {
    token?: string
    token_hash?: string
    redirect_to?: string
    email_action_type?: string
    site_url?: string
    token_new?: string
    token_hash_new?: string
    old_email?: string
    provider?: string
  }
}

function hookError(httpCode: number, message: string) {
  return Response.json({ error: { http_code: httpCode, message } }, { status: httpCode })
}

export async function POST(request: Request) {
  const secret = process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET
  if (!secret) return hookError(500, "Email hook is not configured")

  const body = await request.text()
  let payload: HookPayload
  try {
    const webhook = new Webhook(secret.replace(/^v1,whsec_/, ""))
    payload = webhook.verify(body, Object.fromEntries(request.headers)) as HookPayload
  } catch {
    return hookError(401, "Invalid signature")
  }

  const d = payload.email_data ?? {}
  const action = d.email_action_type ?? ""
  const origin = linkOrigin(d.redirect_to, d.site_url)
  const next = nextPath(action, d.redirect_to)
  const link = (hash?: string) => (hash && hasLink(action) ? callbackLink(origin, hash, action, next) : undefined)

  // Who gets which email. For a secure email change Supabase sends two codes, and (as its docs warn)
  // the field names are reversed: token_hash_new is for the CURRENT address, token_hash for the new one.
  const sends: { to?: string; ctx: Parameters<typeof authEmail>[1] }[] = []
  const base = { email: payload.user?.email, newEmail: payload.user?.new_email, oldEmail: d.old_email, provider: d.provider }
  if (action === "email_change") {
    if (d.token_hash_new) {
      sends.push({ to: payload.user?.email, ctx: { ...base, toCurrent: true, link: link(d.token_hash_new), code: d.token_new } })
      sends.push({ to: payload.user?.new_email, ctx: { ...base, toCurrent: false, link: link(d.token_hash), code: d.token } })
    } else {
      sends.push({ to: payload.user?.new_email ?? payload.user?.email, ctx: { ...base, toCurrent: false, link: link(d.token_hash), code: d.token } })
    }
  } else if (action === "email_changed_notification") {
    sends.push({ to: d.old_email || payload.user?.email, ctx: base })
  } else {
    sends.push({ to: payload.user?.email, ctx: { ...base, link: link(d.token_hash), code: d.token } })
  }

  for (const s of sends) {
    const msg = authEmail(action, s.ctx)
    if (!msg) return hookError(400, `Unknown email type: ${action || "none"}`)
    if (!s.to) return hookError(400, "No email address to send to")
    const out = await deliver({
      channel: "email",
      to: s.to,
      who: "account holder",
      template: `auth_${action}`,
      subject: msg.subject,
      text: msg.text,
      labels: msg.labels,
    })
    if (!out.ok) {
      console.error("send-email hook failed", action, out.error)
      return hookError(500, "We could not send the email. Try again in a minute.")
    }
  }
  return Response.json({})
}
