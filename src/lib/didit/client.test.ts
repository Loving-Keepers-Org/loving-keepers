import { createHmac } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { canonicalBody, createSession, DIDIT_NIN_WORKFLOW_ID, DiditError, verifyWebhook } from "./client"

const fetchMock = vi.fn()
const SECRET = "whsec_unit"
const NOW = 1_800_000_000

beforeEach(() => {
  process.env.DIDIT_API_KEY = "didit_unit_key"
  process.env.DIDIT_WEBHOOK_SECRET = SECRET
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function sign(body: unknown) {
  return createHmac("sha256", SECRET).update(canonicalBody(body), "utf8").digest("hex")
}

describe("didit client", () => {
  it("creates a session with the NIN workflow and the API key", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ session_id: "s1", url: "https://verify.didit.me/session/s1" }), { status: 201 }),
    )
    expect(await createSession({ vendorData: "cg-1", callback: "https://example.ng/done" })).toEqual({
      sessionId: "s1",
      url: "https://verify.didit.me/session/s1",
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://verification.didit.me/v3/session/")
    expect(init.headers["x-api-key"]).toBe("didit_unit_key")
    expect(JSON.parse(init.body)).toMatchObject({ workflow_id: DIDIT_NIN_WORKFLOW_ID, vendor_data: "cg-1" })
  })

  it("reports a refused key", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ detail: "You do not have permission" }), { status: 403 }))
    await expect(createSession({ vendorData: "cg-1", callback: "https://example.ng/done" })).rejects.toBeInstanceOf(DiditError)
  })

  it("accepts a correctly signed, fresh webhook whatever its key order", () => {
    const body = { timestamp: NOW, status: "Approved", session_id: "s1", event_id: "e1", decision: { b: 1, a: [{ z: 1, y: 2 }] } }
    const raw = `{"status":"Approved","event_id":"e1","decision":{"a":[{"y":2,"z":1}],"b":1.0},"session_id":"s1","timestamp":${NOW}}`
    expect(verifyWebhook(raw, sign(body), NOW)?.status).toBe("Approved")
  })

  it("refuses a wrong signature, a missing one, or a changed body", () => {
    const body = { timestamp: NOW, status: "Declined", session_id: "s1", event_id: "e1" }
    expect(verifyWebhook(JSON.stringify(body), "0".repeat(64), NOW)).toBeNull()
    expect(verifyWebhook(JSON.stringify(body), null, NOW)).toBeNull()
    expect(verifyWebhook(JSON.stringify({ ...body, status: "Approved" }), sign(body), NOW)).toBeNull()
  })

  it("refuses an old webhook even when correctly signed", () => {
    const body = { timestamp: NOW - 301, status: "Approved", session_id: "s1", event_id: "e1" }
    expect(verifyWebhook(JSON.stringify(body), sign(body), NOW)).toBeNull()
  })
})
