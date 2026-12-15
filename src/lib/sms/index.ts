import "server-only"

// SMS goes through this interface so the provider can change without touching callers.
// SMS_PROVIDER=termii in production; "console" prints messages in local development only.

export type SmsMessage = { to: string; message: string }
export type SmsProvider = { send(sms: SmsMessage): Promise<{ providerRef?: string }> }

const termii: SmsProvider = {
  async send({ to, message }) {
    const apiKey = process.env.TERMII_API_KEY
    const senderId = process.env.TERMII_SENDER_ID
    const baseUrl = process.env.TERMII_BASE_URL ?? "https://api.ng.termii.com"
    if (!apiKey || !senderId) throw new Error("Termii is not configured: set TERMII_API_KEY and TERMII_SENDER_ID")

    const res = await fetch(`${baseUrl}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        to: to.replace(/^\+/, ""),
        from: senderId,
        sms: message,
        type: "plain",
        channel: "dnd", // transactional route: reaches DND-registered Nigerian numbers
      }),
    })
    const body = (await res.json().catch(() => ({}))) as { message_id?: string; message?: string }
    if (!res.ok) throw new Error(`Termii refused the message (${res.status}): ${body.message ?? "no reason given"}`)
    return { providerRef: body.message_id }
  },
}

const consoleProvider: SmsProvider = {
  async send({ to, message }) {
    if (process.env.NODE_ENV === "production") throw new Error("The console SMS provider is for local development only")
    console.info(`[sms to ${to}] ${message}`)
    return {}
  },
}

export function getSmsProvider(): SmsProvider {
  const name = process.env.SMS_PROVIDER ?? "termii"
  if (name === "termii") return termii
  if (name === "console") return consoleProvider
  throw new Error(`Unknown SMS_PROVIDER "${name}"`)
}
