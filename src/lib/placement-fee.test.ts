import { describe, expect, it } from "vitest"
import { DEFAULT_PLACEMENT_FEES, placementFee, placementTerms, readPlacementFees } from "./placement-fee"

describe("placement fee", () => {
  it("charges the kind, plus the urgent supplement, per caregiver", () => {
    expect(placementFee(DEFAULT_PLACEMENT_FEES, "live_out", false, 1)).toBe(15_000_000)
    expect(placementFee(DEFAULT_PLACEMENT_FEES, "live_in", true, 1)).toBe(25_000_000)
    expect(placementFee(DEFAULT_PLACEMENT_FEES, "special_needs", true, 2)).toBe(60_000_000)
  })

  it("reads the setting, keeping defaults for anything missing", () => {
    expect(readPlacementFees({ live_out: 10_000_000, urgent: "x" })).toEqual({ ...DEFAULT_PLACEMENT_FEES, live_out: 10_000_000 })
    expect(readPlacementFees(null)).toEqual(DEFAULT_PLACEMENT_FEES)
  })

  it("states the guarantee in the terms", () => {
    expect(placementTerms(60).join(" ")).toContain("60 days")
  })
})
