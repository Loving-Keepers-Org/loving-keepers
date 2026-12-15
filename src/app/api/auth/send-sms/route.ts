import { Webhook } from "standardwebhooks"
import { getSmsProvider } from "@/lib/sms"

// Supabase Auth "Send SMS" hook: Supabase makes the one-time code, we deliver it through our SMS
// provider. Supabase signs each call (Standard Webhooks); unsigned or forged calls are refused.

type HookPayload = {
  user: { phone?: string; phone_change?: string }
  sms: { otp: string }
}

function hookError(httpCode: number, message: string) {
  return Response.json({ error: { http_code: httpCode, message } }, { status: httpCode })
}

export async function POST(request: Request) {
  const secret = process.env.SUPABASE_SEND_SMS_HOOK_SECRET
  if (!secret) return hookError(500, "SMS hook is not configured")

  const body = await request.text()
  let payload: HookPayload
  try {
    const webhook = new Webhook(secret.replace(/^v1,whsec_/, ""))
    payload = webhook.verify(body, Object.fromEntries(request.headers)) as HookPayload
  } catch {
    return hookError(401, "Invalid signature")
  }

  // A phone change sends the code to the new number.
  const raw = payload.user.phone_change || payload.user.phone
  if (!raw || !/^\d{8,15}$/.test(raw.replace(/^\+/, ""))) return hookError(400, "No phone number to send to")
  if (!/^\d{4,10}$/.test(payload.sms.otp)) return hookError(400, "Invalid code")

  try {
    await getSmsProvider().send({
      to: `+${raw.replace(/^\+/, "")}`,
      message: `Your Loving Keepers code is ${payload.sms.otp}. Do not share it with anyone.`,
    })
  } catch (error) {
    console.error("send-sms hook failed", error)
    return hookError(502, "We could not send the text message. Try again in a minute.")
  }
  return Response.json({})
}
