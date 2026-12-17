import { describe, expect, it } from "vitest"
import { callbackLink, hasLink, linkOrigin, nextPath } from "./email-links"

describe("sign-in email links", () => {
  it("opens on the site Supabase was asked to return to", () => {
    expect(linkOrigin("https://www.lovingkeepers.com/auth/callback?next=/dashboard")).toBe("https://www.lovingkeepers.com")
    expect(linkOrigin("http://localhost:3000/auth/callback")).toBe("http://localhost:3000")
  })

  it("refuses plain http and junk, falling back to the hook's site URL", () => {
    expect(linkOrigin("http://evil.example/x", "https://www.lovingkeepers.com")).toBe("https://www.lovingkeepers.com")
    expect(linkOrigin("not a url", "https://www.lovingkeepers.com")).toBe("https://www.lovingkeepers.com")
  })

  it("keeps the page the app asked for, and only paths on this site", () => {
    expect(nextPath("signup", "https://www.lovingkeepers.com/auth/callback?next=/welcome?as=caregiver")).toBe("/welcome?as=caregiver")
    expect(nextPath("signup", "https://www.lovingkeepers.com/auth/callback?next=//evil.example")).toBe("/dashboard")
    expect(nextPath("recovery", undefined)).toBe("/reset-password")
    expect(nextPath("signup", "https://www.lovingkeepers.com")).toBe("/dashboard")
  })

  it("builds a callback link with the token hash and verify type", () => {
    const url = new URL(callbackLink("https://www.lovingkeepers.com", "h4sh", "recovery", "/reset-password"))
    expect(url.pathname).toBe("/auth/callback")
    expect(url.searchParams.get("token_hash")).toBe("h4sh")
    expect(url.searchParams.get("type")).toBe("recovery")
    expect(url.searchParams.get("next")).toBe("/reset-password")
  })

  it("knows which emails carry a link", () => {
    expect(hasLink("signup")).toBe(true)
    expect(hasLink("reauthentication")).toBe(false)
    expect(hasLink("password_changed_notification")).toBe(false)
  })
})
