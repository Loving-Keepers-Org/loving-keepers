import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const inserted: unknown[] = []
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ insert: async (row: unknown) => (inserted.push(row), { error: null }) }) }),
}))
const smsSend = vi.fn()
vi.mock("@/lib/sms", () => ({ getSmsProvider: () => ({ send: smsSend }) }))

import { templates, type AlertContext } from "./templates"
import { deliver } from "./send"

const fetchMock = vi.fn()
const env = { ...process.env }
beforeEach(() => {
  inserted.length = 0
  smsSend.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  process.env = { ...env }
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const ctx: AlertContext = {
  kind: "emergency",
  raisedByRole: "caregiver",
  raisedByName: "Bisi Adeyemi",
  recipientFirstName: "Mama",
  areaName: "Lekki and Victoria Island",
  serviceName: "Companionship",
  caregiverName: "Bisi Adeyemi",
  description: "She fell and cannot get up",
  bookingId: "b1",
  mapLink: "https://maps.google.com/?q=6.4,3.4",
  coordinatorPhone: "+2348000000001",
  emergencyNumber: "112",
}

describe("alert messages", () => {
  it("tells the emergency contact what happened, who to call, and 112", () => {
    const { sms } = templates.alertEmergencyContact(ctx, "Chidi")
    expect(sms).toContain("Chidi")
    expect(sms).toContain("emergency button")
    expect(sms).toContain("+2348000000001")
    expect(sms).toContain("112")
  })
  it("keeps the description and location out of text messages", () => {
    for (const sms of [templates.alertStaff(ctx).sms, templates.alertEmergencyContact(ctx, "Chidi").sms]) {
      expect(sms).not.toContain("fell")
      expect(sms).not.toContain("maps.google")
    }
  })
  it("gives coordinators the description, location and booking link by email", () => {
    const { subject, text } = templates.alertStaff(ctx)
    expect(subject).toMatch(/^EMERGENCY/)
    expect(text).toContain("She fell")
    expect(text).toContain("maps.google.com")
    expect(text).toContain("/admin/bookings/b1")
  })
  it("never uses clinical words", () => {
    const all = JSON.stringify([templates.alertStaff(ctx), templates.alertEmergencyContact(ctx, "C"), templates.offerNew({ caregiverFirstName: "B", serviceName: "S", areaName: null, startText: "t", payText: "p" })])
    expect(all).not.toMatch(/nurs|medical|clinical/i)
  })
})

describe("deliver", () => {
  it("records a failure instead of throwing when SMS is not set up", async () => {
    delete process.env.SMS_PROVIDER
    const d = await deliver({ channel: "sms", to: "+2348030000008", who: "emergency contact", template: "alert", text: "x" })
    expect(d.ok).toBe(false)
    expect(d.error).toMatch(/not set up/)
    expect(smsSend).not.toHaveBeenCalled()
    expect(inserted[0]).toMatchObject({ channel: "sms", status: "failed" })
  })
  it("records a provider error as failed", async () => {
    process.env.SMS_PROVIDER = "termii"
    smsSend.mockRejectedValue(new Error("Termii down"))
    const d = await deliver({ channel: "sms", to: "+234", who: "coordinator", template: "alert", text: "x" })
    expect(d).toMatchObject({ ok: false, error: "Termii down" })
  })
  it("sends email through Resend and records it as sent", async () => {
    process.env.RESEND_API_KEY = "re_test"
    process.env.EMAIL_FROM = "Loving Keepers <hello@lovingkeepers.com>"
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: "em_1" }), { status: 200 }))
    const d = await deliver({ channel: "email", to: "c@x.ng", who: "coordinator", template: "alert", subject: "S", text: "Line <b>\n\nTwo" })
    expect(d.ok).toBe(true)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).toMatchObject({ to: ["c@x.ng"], subject: "S" })
    expect(body.html).toContain("&lt;b&gt;")
    expect(inserted[0]).toMatchObject({ status: "sent", provider_ref: "em_1" })
  })
})
