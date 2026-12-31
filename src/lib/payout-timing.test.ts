import { describe, expect, it } from "vitest"
import { payoutSentence, payoutWindow } from "./payout-timing"

describe("payout timing", () => {
  it("adds a day for the daily payout run", () => {
    expect(payoutWindow(24)).toBe("24–48 hours")
  })
  it("covers weekly and monthly bookings", () => {
    expect(payoutSentence(24)).toContain("Weekly and monthly bookings work the same way: 24–48 hours after your last visit")
  })
})
