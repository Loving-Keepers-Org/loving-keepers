import { describe, expect, it } from "vitest"
import { lagosToday, quoteCareDays, quoteProblems, quoteRow, quoteSchema, quoteShownStatus, weekdaysLabel, type QuoteInput } from "./quote"

const good: QuoteInput = {
  email: "family@example.com",
  fullName: "Ada Okafor",
  serviceCode: "companionship",
  title: "Overnight care for two weeks",
  description: "A caregiver stays from 8pm to 8am.",
  startDate: "2027-02-01",
  endDate: "2027-02-14",
  startTime: "20:00",
  hoursPerDay: "12",
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  price: "₦250,000",
  commissionPercent: "20",
  expiresOn: "2027-01-25",
  staffNote: "",
  conversationId: null,
}

describe("quoteSchema", () => {
  it("accepts a complete quote", () => {
    expect(quoteProblems(good)).toEqual({})
  })
  it("refuses a last day before the start, or more than a year of care", () => {
    expect(quoteProblems({ ...good, endDate: "2027-01-31" }).endDate).toMatch(/on or after/)
    expect(quoteProblems({ ...good, endDate: "2028-02-03" }).endDate).toMatch(/a year/)
  })
  it("needs at least one care day in the dates", () => {
    // 1 to 3 February 2027 is Monday to Wednesday.
    expect(quoteProblems({ ...good, endDate: "2027-02-03", weekdays: [6] }).weekdays).toMatch(/None of these days/)
    expect(quoteProblems({ ...good, weekdays: [] }).weekdays).toBeDefined()
  })
  it("lets a one-day quote ignore the days of the week", () => {
    expect(quoteProblems({ ...good, endDate: "2027-02-01", weekdays: [6] })).toEqual({})
  })
  it("must expire on or before the day care starts", () => {
    expect(quoteProblems({ ...good, expiresOn: "2027-02-02" }).expiresOn).toBeDefined()
    expect(quoteProblems({ ...good, expiresOn: "2027-02-01" })).toEqual({})
  })
  it("checks hours, price and commission", () => {
    expect(quoteProblems({ ...good, hoursPerDay: "0" }).hoursPerDay).toBeDefined()
    expect(quoteProblems({ ...good, hoursPerDay: "25" }).hoursPerDay).toBeDefined()
    expect(quoteProblems({ ...good, price: "free" }).price).toBeDefined()
    expect(quoteProblems({ ...good, commissionPercent: "51" }).commissionPercent).toBeDefined()
  })
})

describe("quoteRow", () => {
  it("converts to the database's units", () => {
    const row = quoteRow(quoteSchema.parse({ ...good, email: "Family@Example.com", weekdays: [3, 1, 1], commissionPercent: "17.5" }))
    expect(row).toMatchObject({ email: "family@example.com", price_kobo: 25_000_000, commission_bps: 1750, hours_per_day: 12, weekdays: [1, 3] })
  })
  it("uses the start date's weekday for a one-day quote", () => {
    // 1 February 2027 is a Monday.
    expect(quoteRow(quoteSchema.parse({ ...good, endDate: "2027-02-01", weekdays: [6] })).weekdays).toEqual([1])
  })
})

describe("quote helpers", () => {
  it("lists the care days", () => {
    expect(quoteCareDays("2027-02-01", "2027-02-14", [0, 1, 2, 3, 4, 5, 6])).toHaveLength(14)
    expect(quoteCareDays("2027-02-01", "2027-02-14", [6])).toEqual(["2027-02-06", "2027-02-13"])
    expect(quoteCareDays("2027-02-14", "2027-02-01", [6])).toEqual([])
  })
  it("shows a sent quote past its expiry day as expired", () => {
    expect(quoteShownStatus({ status: "sent", expires_on: "2027-01-24" }, "2027-01-25")).toBe("expired")
    expect(quoteShownStatus({ status: "sent", expires_on: "2027-01-25" }, "2027-01-25")).toBe("sent")
    expect(quoteShownStatus({ status: "accepted", expires_on: "2027-01-01" }, "2027-01-25")).toBe("accepted")
  })
  it("names the days", () => {
    expect(weekdaysLabel([0, 1, 2, 3, 4, 5, 6])).toBe("Every day")
    expect(weekdaysLabel([5, 4, 3, 2, 1])).toBe("Monday to Friday")
    expect(weekdaysLabel([1, 3])).toBe("Mon, Wed")
  })
  it("gives today's date in Lagos", () => {
    expect(lagosToday(new Date("2027-01-01T23:30:00Z"))).toBe("2027-01-02")
  })
})
