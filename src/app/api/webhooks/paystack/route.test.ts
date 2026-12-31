import { createHmac } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/notify/outbox", () => ({ kickOutbox: () => {} }))

const verifyTransaction = vi.fn()
vi.mock("@/lib/paystack/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/paystack/client")>()),
  verifyTransaction: (ref: string) => verifyTransaction(ref),
}))

// A tiny stand-in for the service-role client: records RPCs and remembers processed events.
const rpc = vi.fn()
let seen: { processed_at: string | null } | null = null
const inserts: unknown[] = []
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: (name: string, args: unknown) => rpc(name, args),
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: seen }) }) }),
      insert: async (row: unknown) => {
        inserts.push(row)
        return { error: null }
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}))

import { POST } from "./route"

const KEY = "sk_test_unit"
function post(body: object, signature?: string) {
  const raw = JSON.stringify(body)
  return POST(
    new Request("https://x/api/webhooks/paystack", {
      method: "POST",
      body: raw,
      headers: { "x-paystack-signature": signature ?? createHmac("sha512", KEY).update(raw).digest("hex") },
    }),
  )
}

beforeEach(() => {
  process.env.PAYSTACK_SECRET_KEY = KEY
  rpc.mockReset().mockResolvedValue({ data: "confirmed", error: null })
  verifyTransaction.mockReset()
  seen = null
  inserts.length = 0
})

describe("Paystack webhook", () => {
  it("refuses a bad signature without touching the database", async () => {
    const res = await post({ event: "charge.success", data: { reference: "LK-1" } }, "nope")
    expect(res.status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
    expect(inserts).toHaveLength(0)
  })

  it("records the amount from Paystack's verify call, not from the webhook body", async () => {
    verifyTransaction.mockResolvedValue({
      status: "success",
      reference: "LK-1",
      amountKobo: 1236000,
      currency: "NGN",
      channel: "card",
      cardCountry: "NG",
      paidAt: "2026-12-20T10:00:00Z",
      raw: {},
    })
    const res = await post({ event: "charge.success", data: { id: 5, reference: "LK-1", amount: 1 } })
    expect(res.status).toBe(200)
    expect(verifyTransaction).toHaveBeenCalledWith("LK-1")
    expect(rpc).toHaveBeenCalledWith("record_paystack_charge", expect.objectContaining({ p_reference: "LK-1", p_amount_kobo: 1236000 }))
  })

  it("sends a placement fee (LKP-) to the placement record, not the booking one", async () => {
    verifyTransaction.mockResolvedValue({ status: "success", reference: "LKP-ABC", amountKobo: 15000000, currency: "NGN", channel: "card", cardCountry: "NG", paidAt: null, raw: {} })
    const res = await post({ event: "charge.success", data: { id: 8, reference: "LKP-ABC" } })
    expect(res.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith("record_placement_charge", expect.objectContaining({ p_reference: "LKP-ABC", p_amount_kobo: 15000000 }))
    expect(rpc).not.toHaveBeenCalledWith("record_paystack_charge", expect.anything())
  })

  it("marks an abandoned placement fee as failed", async () => {
    verifyTransaction.mockResolvedValue({ status: "abandoned", reference: "LKP-DEF", amountKobo: 0, currency: "NGN", channel: null, cardCountry: null, paidAt: null, raw: {} })
    await post({ event: "charge.success", data: { id: 9, reference: "LKP-DEF" } })
    expect(rpc).toHaveBeenCalledWith("record_placement_charge_failed", expect.anything())
    expect(rpc).not.toHaveBeenCalledWith("record_paystack_charge_failed", expect.anything())
  })

  it("skips an event it has already processed", async () => {
    seen = { processed_at: "2026-12-20T10:00:00Z" }
    const res = await post({ event: "charge.success", data: { id: 5, reference: "LK-1" } })
    expect(await res.json()).toMatchObject({ duplicate: true })
    expect(verifyTransaction).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it("marks an abandoned charge as failed and never confirms it", async () => {
    verifyTransaction.mockResolvedValue({ status: "abandoned", reference: "LK-2", amountKobo: 0, currency: "NGN", channel: null, cardCountry: null, paidAt: null, raw: {} })
    await post({ event: "charge.success", data: { id: 6, reference: "LK-2" } })
    expect(rpc).toHaveBeenCalledWith("record_paystack_charge_failed", expect.anything())
    expect(rpc).not.toHaveBeenCalledWith("record_paystack_charge", expect.anything())
  })

  it("answers 500 so Paystack retries when recording fails", async () => {
    verifyTransaction.mockRejectedValue(new Error("Paystack down"))
    const res = await post({ event: "charge.success", data: { id: 7, reference: "LK-3" } })
    expect(res.status).toBe(500)
  })

  it("records a processed refund", async () => {
    await post({ event: "refund.processed", data: { id: 991, transaction_reference: "LK-1" } })
    expect(rpc).toHaveBeenCalledWith("record_paystack_refund", expect.objectContaining({ p_paystack_refund_id: "991", p_status: "processed" }))
  })
})
