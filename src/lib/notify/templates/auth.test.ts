import { describe, expect, it } from "vitest"
import { authEmail, type AuthAction } from "./auth"

const ACTIONS: AuthAction[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
  "reauthentication",
  "password_changed_notification",
  "email_changed_notification",
  "phone_changed_notification",
  "identity_linked_notification",
  "identity_unlinked_notification",
  "mfa_factor_enrolled_notification",
  "mfa_factor_unenrolled_notification",
]
const ctx = {
  link: "https://www.lovingkeepers.com/auth/callback?token_hash=abc&type=signup&next=%2Fdashboard",
  code: "123456",
  email: "ada@example.test",
  newEmail: "ada.new@example.test",
  oldEmail: "ada.old@example.test",
  provider: "google",
}

describe("auth emails", () => {
  for (const action of ACTIONS) {
    it(`${action} has a subject and a body with nothing missing`, () => {
      const m = authEmail(action, ctx)!
      expect(m.subject).toMatch(/Loving Keepers|account/)
      const all = `${m.subject} ${m.text}`
      expect(all).not.toMatch(/undefined|null|NaN|\[object/)
    })
  }

  it("returns null for a kind we do not send", () => {
    expect(authEmail("something_new", ctx)).toBeNull()
  })

  it("puts the link on its own line, labelled as a button", () => {
    const m = authEmail("signup", ctx)!
    expect(m.text.split("\n")).toContain(ctx.link)
    expect(m.labels[ctx.link]).toBe("Confirm my email")
    expect(authEmail("recovery", ctx)!.labels[ctx.link]).toBe("Choose a new password")
  })

  it("words an email change for each address", () => {
    const current = authEmail("email_change", { ...ctx, toCurrent: true })!
    const fresh = authEmail("email_change", { ...ctx, toCurrent: false })!
    expect(current.text).toContain("ada.new@example.test")
    expect(current.labels[ctx.link]).toBe("Confirm the change")
    expect(fresh.labels[ctx.link]).toBe("Confirm my new email")
  })

  it("shows the code where one is used, and no button without a link", () => {
    const m = authEmail("reauthentication", { code: "654321" })!
    expect(m.subject).toContain("654321")
    expect(m.text).toContain("654321")
    expect(m.labels).toEqual({})
  })

  it("names the provider in connection notices", () => {
    expect(authEmail("identity_linked_notification", ctx)!.subject).toContain("Google")
  })
})
