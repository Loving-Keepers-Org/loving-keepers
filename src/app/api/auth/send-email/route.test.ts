import { beforeEach, describe, expect, it, vi } from "vitest"
import { Webhook } from "standardwebhooks"

vi.mock("server-only", () => ({}))
const deliver = vi.fn()
vi.mock("@/lib/notify/send", () => ({ deliver: (input: unknown) => deliver(input) }))

import { POST } from "./route"

const RAW = Buffer.from("a-test-secret-of-some-length-1234").toString("base64")
process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET = `v1,whsec_${RAW}`

function signed(payload: unknown, secret = RAW) {
  const body = JSON.stringify(payload)
  const id = "msg_1"
  const ts = new Date()
  const signature = new Webhook(secret).sign(id, ts, body)
  return new Request("https://www.lovingkeepers.com/api/auth/send-email", {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(ts.getTime() / 1000)),
      "webhook-signature": signature,
    },
  })
}

const site = "https://www.lovingkeepers.com"

describe("send-email hook", () => {
  beforeEach(() => {
    deliver.mockReset()
    deliver.mockResolvedValue({ ok: true })
  })

  it("refuses an unsigned or forged call", async () => {
    const forged = signed({ user: { email: "a@example.test" }, email_data: {} }, Buffer.from("another-secret-entirely-xyz").toString("base64"))
    const res = await POST(forged)
    expect(res.status).toBe(401)
    expect(deliver).not.toHaveBeenCalled()
  })

  it("sends a confirmation with a callback link and answers {}", async () => {
    const res = await POST(
      signed({
        user: { email: "ada@example.test" },
        email_data: {
          email_action_type: "signup",
          token: "123456",
          token_hash: "h4sh",
          redirect_to: `${site}/auth/callback?next=/dashboard`,
          site_url: site,
        },
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({})
    expect(deliver).toHaveBeenCalledTimes(1)
    const sent = deliver.mock.calls[0][0]
    expect(sent.to).toBe("ada@example.test")
    expect(sent.template).toBe("auth_signup")
    expect(sent.text).toContain(`${site}/auth/callback?token_hash=h4sh&type=signup&next=%2Fdashboard`)
  })

  it("sends each address its own link in a secure email change (names reversed)", async () => {
    await POST(
      signed({
        user: { email: "old@example.test", new_email: "new@example.test" },
        email_data: {
          email_action_type: "email_change",
          token: "111111",
          token_hash: "for-new",
          token_new: "222222",
          token_hash_new: "for-current",
          site_url: site,
        },
      }),
    )
    expect(deliver).toHaveBeenCalledTimes(2)
    const [toCurrent, toNew] = deliver.mock.calls.map((c) => c[0])
    expect(toCurrent.to).toBe("old@example.test")
    expect(toCurrent.text).toContain("token_hash=for-current")
    expect(toNew.to).toBe("new@example.test")
    expect(toNew.text).toContain("token_hash=for-new")
  })

  it("tells the old address when the email was changed", async () => {
    await POST(
      signed({
        user: { email: "new@example.test" },
        email_data: { email_action_type: "email_changed_notification", old_email: "old@example.test", site_url: site },
      }),
    )
    expect(deliver.mock.calls[0][0].to).toBe("old@example.test")
  })

  it("reports a failed send so Supabase shows an error", async () => {
    deliver.mockResolvedValue({ ok: false, error: "down" })
    const res = await POST(
      signed({ user: { email: "ada@example.test" }, email_data: { email_action_type: "recovery", token_hash: "h", site_url: site } }),
    )
    expect(res.status).toBe(500)
    expect((await res.json()).error.message).toBeTruthy()
  })

  it("refuses a kind of email it does not know", async () => {
    const res = await POST(signed({ user: { email: "ada@example.test" }, email_data: { email_action_type: "carrier_pigeon" } }))
    expect(res.status).toBe(400)
  })
})
