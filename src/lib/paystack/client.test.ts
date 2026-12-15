import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { createSubaccount, listBanks, PaystackError, resolveAccount } from "./client"

const fetchMock = vi.fn()

beforeEach(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_unit"
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))
}

describe("paystack client", () => {
  it("lists active banks, sorted, with the secret key", async () => {
    reply(200, {
      status: true,
      data: [
        { name: "Zenith Bank", code: "057", active: true },
        { name: "Closed Bank", code: "999", active: false },
        { name: "Access Bank", code: "044", active: true },
      ],
    })
    expect(await listBanks()).toEqual([
      { name: "Access Bank", code: "044" },
      { name: "Zenith Bank", code: "057" },
    ])
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer sk_test_unit")
  })

  it("resolves an account name", async () => {
    reply(200, { status: true, data: { account_number: "0123456789", account_name: "HALIMA MUSA" } })
    expect(await resolveAccount("0123456789", "057")).toEqual({ accountName: "HALIMA MUSA" })
  })

  it("turns Paystack refusals into errors with the reason", async () => {
    reply(422, { status: false, message: "Could not resolve account name" })
    await expect(resolveAccount("0000000000", "057")).rejects.toThrow(PaystackError)
  })

  it("creates a subaccount and returns its code", async () => {
    reply(200, { status: true, data: { subaccount_code: "ACCT_abc123" } })
    const result = await createSubaccount({
      businessName: "Halima Musa",
      bankCode: "057",
      accountNumber: "0123456789",
      defaultCommissionPercent: 20,
      caregiverId: "cg-1",
    })
    expect(result).toEqual({ subaccountCode: "ACCT_abc123" })
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sent).toMatchObject({ settlement_bank: "057", account_number: "0123456789", percentage_charge: 20 })
  })

  it("refuses to run without a key", async () => {
    delete process.env.PAYSTACK_SECRET_KEY
    await expect(listBanks()).rejects.toThrow("not configured")
  })
})
