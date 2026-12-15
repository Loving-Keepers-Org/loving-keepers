import { createHmac } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { createRefund, initializeTransaction, listSuccessfulTransactions, verifyTransaction, verifyWebhookSignature } from "./client"

const fetchMock = vi.fn()
beforeEach(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_unit"
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})
const reply = (body: unknown, status = 200) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))
const sign = (body: string, key = "sk_test_unit") => createHmac("sha512", key).update(body).digest("hex")

describe("webhook signature", () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "LK-1" } })
  it("accepts Paystack's HMAC SHA-512 of the raw body", () => {
    expect(verifyWebhookSignature(body, sign(body))).toBe(true)
  })
  it("refuses a missing, wrong or other-key signature", () => {
    expect(verifyWebhookSignature(body, null)).toBe(false)
    expect(verifyWebhookSignature(body, "abc")).toBe(false)
    expect(verifyWebhookSignature(body, sign(body, "sk_test_other"))).toBe(false)
    expect(verifyWebhookSignature(body + " ", sign(body))).toBe(false)
  })
  it("refuses everything when no secret is set", () => {
    expect(verifyWebhookSignature(body, sign(body), "")).toBe(false)
  })
})

describe("payments client", () => {
  it("initialises a split payment: the platform keeps only transaction_charge", async () => {
    reply({ status: true, data: { authorization_url: "https://checkout.paystack.com/x", reference: "LK-1" } })
    const res = await initializeTransaction({
      email: "a@b.ng",
      amountKobo: 1236000,
      reference: "LK-1",
      callbackUrl: "https://example.ng/back",
      subaccount: "ACCT_x",
      transactionChargeKobo: 276000,
    })
    expect(res.authorizationUrl).toBe("https://checkout.paystack.com/x")
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sent).toMatchObject({ amount: 1236000, currency: "NGN", subaccount: "ACCT_x", transaction_charge: 276000, bearer: "account" })
  })

  it("leaves the split out when there is no subaccount", async () => {
    reply({ status: true, data: { authorization_url: "u", reference: "LK-2" } })
    await initializeTransaction({ email: "a@b.ng", amountKobo: 100, reference: "LK-2", callbackUrl: "c", subaccount: null })
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sent.subaccount).toBeUndefined()
    expect(sent.transaction_charge).toBeUndefined()
  })

  it("verifies a transaction and reads the card country", async () => {
    reply({
      status: true,
      data: { status: "success", reference: "LK-1", amount: 1236000, currency: "NGN", channel: "card", paid_at: "2026-12-20T10:00:00Z", authorization: { country_code: "GB" } },
    })
    const tx = await verifyTransaction("LK-1")
    expect(tx).toMatchObject({ status: "success", amountKobo: 1236000, cardCountry: "GB", channel: "card" })
    expect(fetchMock.mock.calls[0][0]).toContain("/transaction/verify/LK-1")
  })

  it("asks for a refund of an exact kobo amount", async () => {
    reply({ status: true, data: { id: 991 } })
    expect(await createRefund("LK-1", 900000)).toEqual({ refundId: "991" })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ transaction: "LK-1", amount: 900000 })
  })

  it("pages through successful transactions", async () => {
    reply({ status: true, data: Array.from({ length: 100 }, (_, i) => ({ reference: `R${i}`, amount: 100, currency: "NGN" })) })
    reply({ status: true, data: [{ reference: "R100", amount: 5, currency: "NGN" }] })
    const rows = await listSuccessfulTransactions(new Date("2026-12-19"), new Date("2026-12-20"))
    expect(rows).toHaveLength(101)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
