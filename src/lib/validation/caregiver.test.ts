import { describe, expect, it } from "vitest"
import { ageOn, availabilitySchema, blockSchema, lagosToday, servicesSchema, toMinutes } from "./caregiver"

describe("ageOn", () => {
  it("counts birthdays correctly", () => {
    expect(ageOn("2008-12-16", "2026-12-15")).toBe(17)
    expect(ageOn("2008-12-15", "2026-12-15")).toBe(18)
    expect(ageOn("1990-02-28", "2026-03-01")).toBe(36)
  })
})

describe("lagosToday", () => {
  it("uses Lagos time, not UTC", () => {
    // 23:30 UTC on 15 Dec is 00:30 on 16 Dec in Lagos (UTC+1).
    expect(lagosToday(new Date("2026-12-15T23:30:00Z"))).toBe("2026-12-16")
  })
})

describe("availabilitySchema", () => {
  const ok = (slots: { weekday: number; start: string; end: string }[]) => availabilitySchema.safeParse({ slots }).success

  it("accepts normal working hours, including until midnight", () => {
    expect(ok([{ weekday: 1, start: "08:00", end: "17:00" }])).toBe(true)
    expect(ok([{ weekday: 5, start: "19:00", end: "24:00" }, { weekday: 6, start: "00:00", end: "07:00" }])).toBe(true)
    expect(ok([{ weekday: 2, start: "07:00", end: "12:00" }, { weekday: 2, start: "12:00", end: "18:00" }])).toBe(true)
  })
  it("rejects backwards, overlapping or too many times", () => {
    expect(ok([{ weekday: 1, start: "17:00", end: "08:00" }])).toBe(false)
    expect(ok([{ weekday: 3, start: "08:00", end: "13:00" }, { weekday: 3, start: "12:00", end: "18:00" }])).toBe(false)
    expect(
      ok([
        { weekday: 4, start: "06:00", end: "08:00" },
        { weekday: 4, start: "09:00", end: "11:00" },
        { weekday: 4, start: "12:00", end: "14:00" },
      ]),
    ).toBe(false)
  })
  it("reads 24:00 as the end of the day", () => {
    expect(toMinutes("24:00")).toBe(1440)
  })
})

describe("blockSchema", () => {
  it("needs the last day on or after the first", () => {
    const today = lagosToday()
    expect(blockSchema.safeParse({ startsOn: today, endsOn: today }).success).toBe(true)
    expect(blockSchema.safeParse({ startsOn: today, endsOn: "2000-01-01" }).success).toBe(false)
    expect(blockSchema.safeParse({ startsOn: "2000-01-01", endsOn: "2000-01-02" }).success).toBe(false)
  })
})

describe("servicesSchema", () => {
  it("needs a service and a listed travel distance", () => {
    expect(servicesSchema.safeParse({ serviceCodes: ["childcare"], travelRadiusKm: "10" }).success).toBe(true)
    expect(servicesSchema.safeParse({ serviceCodes: [], travelRadiusKm: 10 }).success).toBe(false)
    expect(servicesSchema.safeParse({ serviceCodes: ["childcare"], travelRadiusKm: 7 }).success).toBe(false)
  })
})
