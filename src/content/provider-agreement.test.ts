import { describe, expect, it } from "vitest"
import { cancellationSentence } from "./provider-agreement"

describe("agreement cancellation sentence", () => {
  it("follows the seeded rules", () => {
    expect(
      cancellationSentence([
        { min_hours_before: 24, caregiver_share_bps: 0 },
        { min_hours_before: 5, caregiver_share_bps: 2500 },
        { min_hours_before: 0, caregiver_share_bps: 5000 },
      ]),
    ).toBe(
      "If a family cancels 5 to 24 hours before the start, you receive 25%. If they cancel under 5 hours before, or are not there when you arrive, you receive 50% of the service amount. Earlier cancellations are refunded to the family in full.",
    )
  })

  it("changes when an admin changes the rules", () => {
    expect(
      cancellationSentence([
        { min_hours_before: 48, caregiver_share_bps: 0 },
        { min_hours_before: 12, caregiver_share_bps: 3000 },
        { min_hours_before: 0, caregiver_share_bps: 10000 },
      ]),
    ).toContain("12 to 48 hours before the start, you receive 30%")
  })

  it("says so when nothing is paid", () => {
    expect(cancellationSentence([{ min_hours_before: 0, caregiver_share_bps: 0 }])).toBe(
      "If a family cancels, the service amount is refunded to them in full.",
    )
  })
})
