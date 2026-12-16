import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }))

const { clientIp, hashKey, waitMessage, LIMITS } = await import("./rate-limit")

describe("rate limits", () => {
  it("hashes keys per bucket, ignoring case and spaces", () => {
    expect(hashKey("logInEmail", " Ada@Example.com ")).toBe(hashKey("logInEmail", "ada@example.com"))
    expect(hashKey("logInEmail", "ada@example.com")).not.toBe(hashKey("resetEmail", "ada@example.com"))
    expect(hashKey("logInEmail", "ada@example.com")).toMatch(/^[0-9a-f]{64}$/)
  })

  it("uses the first forwarded address", async () => {
    expect(await clientIp()).toBe("203.0.113.7")
  })

  it("says how long to wait in whole minutes", () => {
    expect(waitMessage(30)).toBe("Too many attempts. Try again in 1 minute.")
    expect(waitMessage(301)).toBe("Too many attempts. Try again in 6 minutes.")
  })

  it("keeps the two-step code limit tight", () => {
    expect(LIMITS.twoStepUser.limit).toBeLessThanOrEqual(5)
  })
})
