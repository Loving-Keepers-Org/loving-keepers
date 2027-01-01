import { describe, expect, it } from "vitest"
import { consentSchema, contactSchema, passportSchema, quoteArgs, recipientSchema, requestSchema } from "./family"

const recipient = {
  name: "Mama Okafor",
  ageBand: "older_adult",
  address: "12 Admiralty Way, Lekki Phase 1",
  areaId: "7b0f0a52-1d5e-4c71-9a39-2a5b3f1e4c11",
  healthNotes: "",
  mobilityNotes: "",
  routines: "",
  languages: ["Yoruba"],
  emergencyContactName: "Chidi Okafor",
  emergencyContactPhone: "0803 123 4567",
}

const request = {
  recipientId: "7b0f0a52-1d5e-4c71-9a39-2a5b3f1e4c11",
  serviceCode: "companionship",
  mode: "hourly" as const,
  packageCode: "",
  packageKind: "" as const,
  packageDays: 0,
  startDate: "2027-01-10",
  startTime: "09:00",
  hours: 6,
  weekdays: [],
  duties: "",
  notes: "",
}

describe("recipient", () => {
  it("normalises the emergency phone number", () => {
    expect(recipientSchema.parse(recipient).emergencyContactPhone).toBe("+2348031234567")
  })
  it("needs the house number and street", () => {
    expect(recipientSchema.safeParse({ ...recipient, address: "Lekki" }).success).toBe(false)
  })
})

describe("consent", () => {
  const base = { basis: "recipient_consent", consentBy: "Mama Okafor", confirm: true }
  it("lets an adult consent for themselves", () => {
    expect(consentSchema.safeParse({ ...base, ageBand: "older_adult" }).success).toBe(true)
  })
  it("does not let a child consent for themselves", () => {
    const r = consentSchema.safeParse({ ...base, ageBand: "teen" })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].path).toEqual(["basis"])
  })
  it("needs the confirmation ticked", () => {
    expect(consentSchema.safeParse({ ...base, ageBand: "adult", confirm: false }).success).toBe(false)
  })
})

describe("passport", () => {
  const empty = { communication: "", routines: "", sensory: "", triggers: "", mobility: "", appointments: "", do_not_do: "" }
  it("needs communication or routines", () => {
    expect(passportSchema.safeParse(empty).success).toBe(false)
    expect(passportSchema.safeParse({ ...empty, routines: "Lunch at 1pm" }).success).toBe(true)
  })
})

describe("care circle", () => {
  it("needs an email address and lowercases it", () => {
    expect(contactSchema.safeParse({ email: "", phone: "", canManage: false, confirm: true }).success).toBe(false)
    expect(contactSchema.parse({ email: "Ada@Example.com", phone: "", canManage: false, confirm: true }).email).toBe("ada@example.com")
  })
  it("rejects a bad phone number", () => {
    expect(contactSchema.safeParse({ email: "a@b.co", phone: "123", canManage: false, confirm: true }).success).toBe(false)
  })
})

describe("request", () => {
  it("no longer accepts an hourly request", () => {
    expect(requestSchema.safeParse(request).success).toBe(false)
  })
  it("needs a daily, weekly or monthly package", () => {
    expect(requestSchema.safeParse({ ...request, mode: "package" }).success).toBe(false)
    const daily = { ...request, mode: "package" as const, packageCode: "childcare_daily", packageKind: "shift" as const, packageDays: 1 }
    expect(requestSchema.safeParse(daily).success).toBe(true)
  })
  it("needs the package's number of weekdays", () => {
    const weekly = { ...request, mode: "package" as const, packageCode: "weekly_5x8", packageKind: "weekly" as const, packageDays: 5 }
    expect(requestSchema.safeParse({ ...weekly, weekdays: [1, 2, 3] }).success).toBe(false)
    expect(requestSchema.safeParse({ ...weekly, weekdays: [1, 2, 3, 4, 5] }).success).toBe(true)
  })
  it("sends explicit nulls to the quote for an hourly booking", () => {
    expect(quoteArgs(request)).toEqual({ p_service_code: "companionship", p_package_code: null, p_hours: 6, p_weekdays: null, p_start_date: "2027-01-10" })
  })
  it("sends no hours and the weekdays for a weekly package", () => {
    expect(
      quoteArgs({ ...request, mode: "package", packageCode: "weekly_5x8", packageKind: "weekly", weekdays: [1, 3] }),
    ).toEqual({ p_service_code: "companionship", p_package_code: "weekly_5x8", p_hours: null, p_weekdays: [1, 3], p_start_date: "2027-01-10" })
  })
  it("leaves the start date out until one is chosen", () => {
    expect(quoteArgs({ ...request, startDate: "" })).not.toHaveProperty("p_start_date")
  })
  it("sends no weekdays for a single shift", () => {
    expect(quoteArgs({ ...request, mode: "package", packageCode: "shift_12", packageKind: "shift", weekdays: [1] }).p_weekdays).toBeNull()
  })
})
