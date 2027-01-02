import { describe, expect, it } from "vitest"
import { bucketLabel, change, parsePeriod, shortNaira, waited } from "./overview"

describe("overview helpers", () => {
  it("falls back to 7 days for unknown periods", () => {
    expect(parsePeriod("30d")).toBe("30d")
    expect(parsePeriod("forever")).toBe("7d")
    expect(parsePeriod(undefined)).toBe("7d")
  })

  it("compares with the period before", () => {
    expect(change(118, 100, true)).toEqual({ text: "+18%", dir: "up" })
    expect(change(96, 100, true)).toEqual({ text: "−4%", dir: "down" })
    expect(change(5, 0, true)).toEqual({ text: "New", dir: "up" })
    expect(change(31, 25, false)).toEqual({ text: "+6", dir: "up" })
    expect(change(0, 0, true)).toEqual({ text: "No change", dir: "flat" })
  })

  it("labels buckets for each period", () => {
    expect(bucketLabel("2027-01-02T09:00", "today")).toEqual({ short: "9am", long: "9am to 10am" })
    expect(bucketLabel("2027-01-02T23:00", "today").long).toBe("11pm to 12am")
    expect(bucketLabel("2027-01-02T00:00", "7d").short).toBe("Sat")
    expect(bucketLabel("2027-01-14T00:00", "30d")).toEqual({ short: "14", long: "Thu 14 Jan" })
    expect(bucketLabel("2026-03-01T00:00", "12m")).toEqual({ short: "Mar", long: "Mar 2026" })
  })

  it("says how long something has waited", () => {
    const now = Date.parse("2027-01-02T12:00:00Z")
    expect(waited("2027-01-02T11:48:00Z", now)).toBe("12 min")
    expect(waited("2027-01-02T09:00:00Z", now)).toBe("3 h")
    expect(waited("2026-12-31T12:00:00Z", now)).toBe("2 d")
  })

  it("shortens naira", () => {
    expect(shortNaira(85_000)).toBe("₦850")
    expect(shortNaira(1_250_000)).toBe("₦12.5k")
    expect(shortNaira(203_000_000)).toBe("₦2.03m")
  })
})
