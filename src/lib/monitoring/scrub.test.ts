import { describe, expect, it } from "vitest"
import type { ErrorEvent } from "@sentry/nextjs"
import { scrubEvent } from "./scrub"

describe("error report scrubbing", () => {
  it("keeps the path and drops query strings, cookies, bodies, headers and IP addresses", () => {
    const event = {
      type: undefined,
      request: {
        method: "POST",
        url: "https://www.lovingkeepers.com/auth/callback?code=secret-reset-code",
        cookies: { "sb-x-auth-token": "token" },
        data: { health_notes: "Diabetic" },
        headers: { authorization: "Bearer x" },
      },
      user: { id: "u1", ip_address: "203.0.113.7", email: "ada@example.com" },
      extra: { address: "4 Admiralty Way" },
      breadcrumbs: [{ category: "fetch", data: { url: "/api/x?token=abc", method: "GET" } }],
    } as unknown as ErrorEvent
    const out = scrubEvent(event)
    expect(out.request).toEqual({ method: "POST", url: "https://www.lovingkeepers.com/auth/callback" })
    expect(out.user).toEqual({ id: "u1" })
    expect(out.extra).toBeUndefined()
    expect(out.breadcrumbs?.[0].data).toEqual({ url: "/api/x", method: "GET" })
    expect(JSON.stringify(out)).not.toMatch(/Diabetic|Admiralty|203\.0\.113|ada@|secret-reset|Bearer/)
  })
})
