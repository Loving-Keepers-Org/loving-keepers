import { describe, expect, it } from "vitest"
import { buildStatement, categoryLabel, csv, entrySchema, monthRange, parseRange, recentMonths, type Summary } from "./books"

const summary = (categories: Summary["categories"]): Summary => ({ from: "2027-01-01", to: "2027-01-31", categories, our_share: 0, by_service: [], by_city: [], owed_to_caregivers: 0, held_for_care: 0 })

describe("statement", () => {
  it("adds up revenue, costs, fees and expenses, keeping capital outside the result", () => {
    const s = buildStatement(
      summary({
        family_payment: { in: 1_000_000, out: 0, n: 4 },
        placement_fee: { in: 200_000, out: 0, n: 1 },
        interest: { in: 5_000, out: 0, n: 1 },
        caregiver_payout: { in: 0, out: 700_000, n: 3 },
        refund: { in: 0, out: 50_000, n: 1 },
        paystack_fee: { in: 0, out: 18_000, n: 5 },
        marketing: { in: 0, out: 100_000, n: 2 },
        software: { in: 0, out: 30_000, n: 1 },
        owner_investment: { in: 500_000, out: 0, n: 1 },
      }),
    )
    expect(s.revenueTotal).toBe(1_205_000)
    expect(s.grossMargin).toBe(1_205_000 - 750_000)
    expect(s.expensesTotal).toBe(130_000)
    expect(s.net).toBe(455_000 - 18_000 - 130_000)
    expect(s.expenses.map((e) => e.key)).toEqual(["marketing", "software"])
    expect(s.capital).toEqual([{ key: "owner_investment", label: "Owner investment", kobo: 500_000, n: 1 }])
    expect(s.cashIn - s.cashOut).toBe(1_705_000 - 898_000)
  })

  it("works with an empty month", () => {
    const s = buildStatement(summary({}))
    expect(s.net).toBe(0)
    expect(s.expenses).toEqual([])
    expect(s.revenue.map((l) => l.kobo)).toEqual([0, 0])
  })
})

describe("periods", () => {
  const now = new Date("2027-01-02T12:00:00Z")
  it("defaults to this month and reads months, the year so far and custom ranges", () => {
    expect(parseRange({}, now)).toMatchObject({ from: "2027-01-01", to: "2027-01-31", label: "January 2027" })
    expect(parseRange({ period: "2026-02" }, now)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" })
    expect(parseRange({ period: "2027-05" }, now).key).toBe("2027-01") // the future falls back
    expect(parseRange({ period: "ytd" }, now)).toMatchObject({ from: "2027-01-01", to: "2027-01-02" })
    expect(parseRange({ period: "custom", from: "2026-12-01", to: "2026-12-15" }, now)).toMatchObject({ from: "2026-12-01", to: "2026-12-15" })
    expect(parseRange({ period: "custom", from: "2026-12-15", to: "2026-12-01" }, now).key).toBe("2027-01")
  })
  it("knows leap years and lists recent months", () => {
    expect(monthRange("2028-02").to).toBe("2028-02-29")
    expect(recentMonths(3, now)).toEqual(["2027-01", "2026-12", "2026-11"])
  })
})

describe("entries", () => {
  const base = { kind: "expense", category: "marketing", occurred_on: "2027-01-02", description: "Ads", amount: "5000", paid_via: "bank" } as const
  it("accepts a valid entry and rejects a category from another kind", () => {
    expect(entrySchema.safeParse(base).success).toBe(true)
    expect(entrySchema.safeParse({ ...base, category: "owner_investment" }).success).toBe(false)
    expect(entrySchema.safeParse({ ...base, kind: "capital_in", category: "owner_investment" }).success).toBe(true)
  })
  it("labels categories", () => {
    expect(categoryLabel("caregiver_payout")).toBe("Caregiver payouts")
    expect(categoryLabel("transfer_fees")).toBe("Paystack transfer fees")
  })
  it("writes safe CSV cells", () => {
    expect(csv("plain")).toBe("plain")
    expect(csv('say "hi", ok')).toBe('"say ""hi"", ok"')
    expect(csv("=SUM(A1)")).toBe("'=SUM(A1)")
    expect(csv(null)).toBe("")
  })
})
