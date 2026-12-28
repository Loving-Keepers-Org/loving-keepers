import { describe, expect, it } from "vitest"
import { isUrgent } from "./urgency"

describe("isUrgent", () => {
  const sent = "2027-01-10T09:00:00Z"
  it("flags care starting within 72 hours of the request", () => {
    expect(isUrgent("2027-01-11T09:00:00Z", sent)).toBe(true)
    expect(isUrgent("2027-01-13T09:00:00Z", sent)).toBe(true)
  })
  it("does not flag later starts, past starts or bad dates", () => {
    expect(isUrgent("2027-01-13T09:00:01Z", sent)).toBe(false)
    expect(isUrgent("2027-01-09T09:00:00Z", sent)).toBe(false)
    expect(isUrgent("not a date", sent)).toBe(false)
  })
})
