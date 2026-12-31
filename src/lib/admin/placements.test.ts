import { describe, expect, it } from "vitest"
import { PLACEMENT_FILTERS, PLACEMENT_STATUSES, PLACEMENT_STATUS_LABEL, placementStale } from "./placements"

describe("placement statuses", () => {
  it("labels every status and files each under one tab", () => {
    for (const s of PLACEMENT_STATUSES) {
      expect(PLACEMENT_STATUS_LABEL[s]).toBeTruthy()
      expect(PLACEMENT_FILTERS.filter((f) => (f.statuses as readonly string[]).includes(s))).toHaveLength(1)
    }
  })
  it("flags enquiries left with the team for more than 3 days", () => {
    const now = new Date("2027-01-10T12:00:00Z")
    expect(placementStale("new", "2027-01-07T11:00:00Z", now)).toBe(true)
    expect(placementStale("new", "2027-01-08T12:00:00Z", now)).toBe(false)
    expect(placementStale("sourcing", "2027-01-01T12:00:00Z", now)).toBe(true)
  })
  it("does not flag enquiries waiting on the family, or finished", () => {
    const now = new Date("2027-01-10T12:00:00Z")
    expect(placementStale("info_needed", "2027-01-01T12:00:00Z", now)).toBe(false)
    expect(placementStale("closed", "2027-01-01T12:00:00Z", now)).toBe(false)
  })
})
