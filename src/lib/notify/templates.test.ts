import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/server", () => ({ after: () => {} }))

// A stand-in outbox: claim returns the rows once, finish records the outcome.
let queue: Record<string, unknown>[] = []
const finished: Record<string, unknown>[] = []
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "claim_notifications") {
        const batch = queue
        queue = []
        return { data: batch, error: null }
      }
      finished.push(args)
      return { data: null, error: null }
    },
  }),
}))
const smsSend = vi.fn()
vi.mock("@/lib/sms", () => ({ getSmsProvider: () => ({ send: smsSend }) }))

import { TEMPLATES, render } from "./templates"
import { dispatchOutbox } from "./outbox"

const soon = new Date(Date.now() + 3 * 3600_000).toISOString()
const sample: Record<string, unknown> = {
  to_first: "Ngozi",
  booking_id: "b1",
  request_id: "r1",
  service: "Companionship",
  recipient: "Papa",
  area: "Lekki and Victoria Island",
  start_at: soon,
  end_at: soon,
  slot_start: soon,
  expires_at: soon,
  review_until: soon,
  at: soon,
  caregiver_first: "Halima",
  caregiver_name: "Halima Bello",
  family_first: "Ngozi",
  service_kobo: 1200000,
  caregiver_net_kobo: 960000,
  paid_kobo: 1236000,
  amount_kobo: 760000,
  held_kobo: 200000,
  disputed_kobo: 200000,
  refund_kobo: 900000,
  caregiver_share_kobo: 300000,
  net_kobo: 860000,
  profiles: 2,
  reference: "LK-ABC",
  paid: true,
  last: true,
  note: "She had a fall in the garden but is fine",
  description: "Left two hours early and was rude",
  outcome: "Left one hour early",
  reason: "No caregiver free that week",
  side: "family",
  inviter: "Ada Okafor",
  invite_email: "ngozi@example.test",
  expires_on: "2027-01-20",
  start_date: "2027-01-25",
  quote_id: "q1",
  title: "Overnight care for two weeks",
  price_kobo: 25000000,
  question: "Can she climb stairs on her own?",
  doc_type: "police_certificate",
  member: "Tunde Okafor",
  recipient_id: "p1",
  was_member: true,
  kind: "amount_mismatch",
  caregiver_id: "c1",
  service_name: "Companionship",
  approved: true,
  serious: true,
  token: "a".repeat(64),
  fee_kobo: 15000000,
  fee_kind: "live_in",
  urgent: true,
  caregivers: 1,
  guarantee_days: 60,
  guarantee_until: "2027-03-26",
  enquiry_id: "e1",
  family_name: "Ngozi Okafor",
  ate: "poor",
  drank: "good",
  mood: "unwell",
  medicine: "refused",
  changed: true,
  change_details: "Walking more slowly than usual",
  had_incident: true,
  summary: "Helped her wash and dress, made lunch, went for a short walk",
}

describe("every template", () => {
  const names = Object.keys(TEMPLATES)
  it("covers every event the database queues", () => {
    expect(names.sort()).toEqual(
      [
        "application_received",
        "booking_cancelled",
        "booking_cancelled_family",
        "booking_confirmed_caregiver",
        "booking_confirmed_family",
        "caregiver_approved",
        "care_circle_invite",
        "contact_received",
        "placement_enquiry_received",
        "custom_care_received",
        "care_waitlist_joined",
        "area_opened",
        "area_opened_staff",
        "area_thin_staff",
        "quote_sent",
        "quote_declined_staff",
        "request_info_needed",
        "request_info_reply_staff",
        "incident_reported",
        "placement_payment_requested",
        "placement_paid",
        "placement_paid_staff",
        "visit_log_flagged_staff",
        "checked_in",
        "checked_out",
        "issue_decided",
        "issue_raised_caregiver",
        "issue_raised_staff",
        "no_match",
        "offer_new",
        "payout_released",
        "refund_sent",
        "reminder_24h",
        "reminder_2h",
        "shortlist_ready",
        "application_reminder",
        "application_submitted_staff",
        "booking_reassigned_caregiver",
        "booking_needs_caregiver",
        "booking_needs_caregiver_urgent",
        "caregiver_changed",
        "finding_caregiver",
        "care_circle_joined",
        "care_circle_left",
        "caregiver_interview",
        "interview_scheduled",
        "interview_cancelled",
        "interview_reminder",
        "caregiver_rejected",
        "caregiver_replaced_family",
        "caregiver_suspended",
        "document_expiring",
        "document_rejected",
        "payment_flag_staff",
        "payout_failed_staff",
        "request_new_staff",
        "request_received",
        "review_request",
        "service_decision",
        "strike_recorded",
        "support_message_staff",
        "support_reply",
        "waitlist_joined",
        "welcome",
      ].sort(),
    )
  })

  for (const name of names) {
    for (const side of ["family", "caregiver"]) {
      it(`${name} (${side}) renders a subject, an email and a short text`, () => {
        const m = render(name, { ...sample, side })!
        expect(m.subject.length).toBeGreaterThan(5)
        expect(m.text).toContain("\n")
        expect(m.sms.length).toBeLessThanOrEqual(300)
        const all = `${m.subject} ${m.text} ${m.sms}`
        expect(all).not.toMatch(/undefined|NaN|\[object/)
        expect(all).not.toMatch(/nurs|medical|clinical|protected payment/i)
      })
    }
  }

  it("keeps notes, descriptions and addresses out of texts", () => {
    for (const name of names) {
      const sms = render(name, sample)!.sms
      expect(sms).not.toContain("fall")
      expect(sms).not.toContain("rude")
      expect(sms).not.toContain("Bishop")
    }
  })

  it("tells a caregiver where their interview is, but keeps the place out of the text", () => {
    const booked = { ...sample, mode: "in_person", place: "12 Admiralty Way, Lekki", details: "Bring your BLS card" }
    const m = render("interview_scheduled", booked)!
    expect(m.text).toContain("12 Admiralty Way, Lekki")
    expect(m.text).toContain("Bring your BLS card")
    expect(m.sms).not.toContain("Admiralty")
    const moved = render("interview_scheduled", { ...booked, changed: true })!
    expect(moved.subject).toMatch(/has moved/)
    const video = render("interview_reminder", { ...booked, mode: "video", place: "https://meet.example.test/x" })!
    expect(video.text).toContain("https://meet.example.test/x")
    expect(video.sms).toContain("video call")
  })

  it("puts the receipt details in the family's confirmation", () => {
    const m = render("booking_confirmed_family", sample)!
    expect(m.text).toContain("LK-ABC")
    expect(m.text).toMatch(/12,360/)
  })

  it("sends the family a quote link and the address to sign in with", () => {
    const m = render("quote_sent", { ...sample, to_address: "ngozi@example.test" })!
    expect(m.subject).toContain("Overnight care for two weeks")
    expect(m.text).toContain("/account/quotes/q1")
    expect(m.text).toMatch(/250,000/)
    expect(m.text).toContain("20 January 2027")
  })

  it("keeps the coordinator's question out of the text message", () => {
    const m = render("request_info_needed", sample)!
    expect(m.text).toContain("Can she climb stairs")
    expect(m.sms).not.toContain("stairs")
  })

  it("never shows the caregiver a surname or address in a new offer", () => {
    const m = render("offer_new", sample)!
    expect(`${m.text}${m.sms}`).not.toContain("Papa")
  })

  it("tells someone without an account to sign up with the invited address", () => {
    const m = render("care_circle_invite", { ...sample, has_account: false, can_manage: true })!
    expect(m.subject).toBe("Ada Okafor added you to Papa's care circle")
    expect(m.text).toContain("ngozi@example.test")
    expect(m.text).toContain("/sign-up")
    expect(m.text).toContain("request and cancel care")
  })

  it("sends someone with an account to their family page, without booking rights unless given", () => {
    const m = render("care_circle_invite", { ...sample, has_account: true, can_manage: false })!
    expect(m.text).toContain("/account")
    expect(m.text).not.toContain("/sign-up")
    expect(m.text).not.toContain("request and cancel care")
  })

  it("returns nothing for an unknown template", () => {
    expect(render("nope", sample)).toBeNull()
  })
})

describe("sender", () => {
  const env = { ...process.env }
  const fetchMock = vi.fn()
  beforeEach(() => {
    finished.length = 0
    smsSend.mockReset()
    vi.stubGlobal("fetch", fetchMock)
    process.env.RESEND_API_KEY = "re_test"
    process.env.EMAIL_FROM = "Loving Keepers <hello@lovingkeepers.com>"
  })
  afterEach(() => {
    process.env = { ...env }
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it("sends email, skips texts when SMS is off, and drops what is too late or unknown", async () => {
    delete process.env.SMS_PROVIDER
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "em_1" }), { status: 200 }))
    queue = [
      { id: "1", channel: "email", template: "checked_out", payload: sample, to_address: "n@x.ng" },
      { id: "2", channel: "sms", template: "checked_out", payload: sample, to_address: "+234" },
      { id: "3", channel: "email", template: "reminder_2h", payload: { ...sample, slot_start: new Date(Date.now() - 60_000).toISOString() }, to_address: "n@x.ng" },
      { id: "4", channel: "email", template: "nope", payload: sample, to_address: "n@x.ng" },
    ]
    expect(await dispatchOutbox()).toEqual({ sent: 1, failed: 3 })
    const byId = Object.fromEntries(finished.map((f) => [f.p_id, f]))
    expect(byId["1"]).toMatchObject({ p_ok: true, p_provider_ref: "em_1" })
    expect(byId["2"]).toMatchObject({ p_ok: false, p_retry: false, p_error: "SMS is not set up" })
    expect(byId["3"]).toMatchObject({ p_ok: false, p_retry: false })
    expect(byId["4"]).toMatchObject({ p_ok: false, p_retry: false })
    expect(smsSend).not.toHaveBeenCalled()
  })

  it("retries when the provider fails", async () => {
    process.env.SMS_PROVIDER = "termii"
    smsSend.mockRejectedValue(new Error("Termii down"))
    queue = [{ id: "5", channel: "sms", template: "checked_in", payload: { ...sample, at: new Date().toISOString() }, to_address: "+234" }]
    await dispatchOutbox()
    expect(finished[0]).toMatchObject({ p_ok: false, p_retry: true, p_error: "Termii down" })
  })
})
