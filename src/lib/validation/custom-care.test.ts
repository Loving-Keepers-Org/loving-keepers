import { describe, expect, it } from "vitest"
import { customCareRow, customCareSchema, standardFit, type CustomCareInput } from "./custom-care"

const offer = {
  services: [{ code: "personal_care" }, { code: "domestic_help" }, { code: "childcare" }],
  carePackages: [{ code: "home_support", components: ["personal_care", "domestic_help"] }],
  packages: [
    { serviceCode: "personal_care", kind: "shift" as const, days: 1, hours: 8 },
    { serviceCode: "personal_care", kind: "weekly" as const, days: 5, hours: 8 },
    { serviceCode: "personal_care", kind: "monthly" as const, days: 5, hours: 8 },
    { serviceCode: "home_support", kind: "monthly" as const, days: 5, hours: 8 },
  ],
}

const base: CustomCareInput = {
  services: ["personal_care"],
  recipient: "parent",
  ageBand: "older_adult",
  location: "Ikeja, Lagos",
  arrangement: "day",
  weekdays: [1, 2, 3, 4, 5],
  startTime: "09:00",
  hoursPerDay: "8",
  duration: "ongoing",
  startOn: "",
  caregiverGender: "any",
  languages: "",
  experience: "",
  careNeeds: "Help with washing, meals and company through the day.",
  budget: "",
  other: "",
  fullName: "Ada Obi",
  email: "Ada@Example.test",
  phone: "08031234567",
  contactMethod: "whatsapp",
  abroad: false,
  consent: true,
}

describe("standardFit", () => {
  it("points weekday daytime care for one service to its plans", () => {
    expect(standardFit(base, offer)).toBe("personal_care")
  })
  it("points the services of a care package to the package", () => {
    expect(standardFit({ ...base, services: ["domestic_help", "personal_care"] }, offer)).toBe("home_support")
  })
  it("sends anything else for a quote", () => {
    expect(standardFit({ ...base, hoursPerDay: "10" }, offer)).toBeNull()
    expect(standardFit({ ...base, weekdays: [1, 2, 3] }, offer)).toBeNull()
    expect(standardFit({ ...base, arrangement: "overnight" }, offer)).toBeNull()
    expect(standardFit({ ...base, services: ["personal_care", "childcare"] }, offer)).toBeNull()
  })
  it("fits a single day to the daily plan", () => {
    expect(standardFit({ ...base, duration: "one_off", weekdays: [3] }, offer)).toBe("personal_care")
  })
})

describe("customCareSchema", () => {
  it("accepts a full request and builds the row", () => {
    const r = customCareSchema.safeParse(base)
    expect(r.success).toBe(true)
    const row = customCareRow(r.data!)
    expect(row.email).toBe("ada@example.test")
    expect(row.phone).toBe("+2348031234567")
    expect(row.hours_per_day).toBe(8)
  })
  it("needs days, a start time and hours for daytime or overnight care", () => {
    const r = customCareSchema.safeParse({ ...base, weekdays: [], startTime: "", hoursPerDay: "" })
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["hoursPerDay", "startTime", "weekdays"])
  })
  it("leaves the schedule to a coordinator for live-in care", () => {
    const r = customCareSchema.safeParse({ ...base, arrangement: "live_in", weekdays: [], startTime: "", hoursPerDay: "" })
    expect(r.success).toBe(true)
    expect(customCareRow(r.data!).hours_per_day).toBeNull()
  })
})
