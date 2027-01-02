import { describe, expect, it } from "vitest"
import { LINKS, summary, toInApp } from "./in-app"
import { TEMPLATES } from "./templates"

const ID = "7d3f1c2a-1b2c-4d5e-8f90-a1b2c3d4e5f6"
const soon = new Date(Date.now() + 3 * 3600_000).toISOString()
const base = { to_first: "Ngozi", service: "Companionship", recipient: "Papa", caregiver_first: "Halima", start_at: soon, end_at: soon, expires_at: soon, at: soon }
const row = (template: string, payload: Record<string, unknown> = {}, read_at: string | null = null) => ({ id: "n1", template, payload: { ...base, ...payload }, read_at, created_at: "2027-01-02T09:00:00Z" })

describe("summary", () => {
  it("skips the greeting and keeps the first real paragraph", () => {
    expect(summary("Hello Ada,\n\nYour booking is confirmed.\n\nThanks")).toBe("Your booking is confirmed.")
  })

  it("drops links and trailing colons", () => {
    expect(summary("Hi Ada,\n\nSee the details here: https://www.lovingkeepers.com/account/bookings/1")).toBe("See the details here")
  })

  it("keeps long text to one short line", () => {
    const out = summary(`Hello,\n\n${"word ".repeat(100)}`)
    expect(out.length).toBeLessThanOrEqual(200)
    expect(out.endsWith("…")).toBe(true)
  })

  it("gives an empty line for empty text", () => {
    expect(summary("")).toBe("")
  })
})

describe("toInApp", () => {
  it("only links templates that exist", () => {
    const names = new Set(Object.keys(TEMPLATES))
    expect(Object.keys(LINKS).filter((n) => !names.has(n))).toEqual([])
  })

  it("uses the email subject and links to the booking", () => {
    const item = toInApp(row("booking_confirmed_family", { booking_id: ID, first_name: "Ada" }), "family")
    expect(item).not.toBeNull()
    expect(item!.title.length).toBeGreaterThan(0)
    expect(item!.href).toBe(`/account/bookings/${ID}`)
    expect(item!.action).toBe("View booking")
    expect(item!.unread).toBe(true)
    expect(item!.body).not.toMatch(/https?:\/\//)
  })

  it("ignores ids that aren't ids", () => {
    const item = toInApp(row("booking_confirmed_family", { booking_id: "../../admin" }), "family")
    expect(item!.href).toBe("/account/bookings")
  })

  it("never sends someone to another area's pages", () => {
    const item = toInApp(row("booking_confirmed_family", { booking_id: ID }), "admin")
    expect(item!.href).toBe("/admin")
    expect(item!.action).toBe("View")
  })

  it("opens the chat for support replies in every area", () => {
    for (const area of ["family", "caregiver", "admin"] as const) {
      const item = toInApp(row("support_reply", {}), area)
      expect(item!.chat).toBe(true)
    }
  })

  it("marks read rows and skips unknown templates", () => {
    expect(toInApp(row("offer_new", {}, "2027-01-02T10:00:00Z"), "caregiver")!.unread).toBe(false)
    expect(toInApp(row("no_such_template"), "family")).toBeNull()
  })

  it("leaves out rows a template can't read", () => {
    expect(toInApp({ ...row("offer_new"), payload: { start_at: "not a date" } }, "caregiver")).toBeNull()
  })
})
