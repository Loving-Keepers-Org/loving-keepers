import { describe, expect, it } from "vitest"
import { careDays, datedUplift, estimate } from "./estimate"

describe("price estimate", () => {
  it("prices hours at the hourly rate plus the fee", () => {
    expect(estimate({ hourlyKobo: 200000, hours: 5, feeBps: 300 })).toEqual({ base: 1000000, uplift: 0, dated: 0, fee: 30000, total: 1030000 })
  })
  it("prices a package with the special-needs uplift before the fee", () => {
    expect(estimate({ hourlyKobo: 300000, hours: 5, packagePriceKobo: 20000000, upliftBps: 2000, feeBps: 500 }).total).toBe(25200000)
  })
})

describe("weekend and holiday rates", () => {
  const rates = { weekendBps: 2000, holidayBps: 5000, holidays: ["2027-02-03"] }
  it("adds nothing on a weekday", () => {
    expect(datedUplift(1800000, "shift", "2027-01-06", [], rates)).toBe(0)
  })
  it("adds 20% on a Saturday and 50% on a holiday", () => {
    expect(datedUplift(1800000, "shift", "2027-01-09", [], rates)).toBe(360000)
    expect(datedUplift(1800000, "shift", "2027-02-03", [], rates)).toBe(900000)
  })
  it("shares a week's price over its care days", () => {
    expect(datedUplift(8500000, "weekly", "2027-01-04", [1, 2, 3, 4, 6], rates)).toBe(340000)
    expect(datedUplift(8500000, "weekly", "2027-02-01", [1, 2, 3, 4, 5], rates)).toBe(850000)
  })
  it("counts a month's care days up to the day before the same date next month", () => {
    expect(careDays("monthly", "2027-01-31", [0, 1, 2, 3, 4, 5, 6])).toHaveLength(28)
    expect(careDays("monthly", "2027-01-04", [1, 2, 3, 4, 5])).toHaveLength(23)
  })
  it("adds the extra before the payment fee", () => {
    const e = estimate({ hourlyKobo: 0, hours: 8, packagePriceKobo: 1800000, feeBps: 300, dated: { kind: "shift", startDate: "2027-01-09", weekdays: [], rates } })
    expect(e).toEqual({ base: 1800000, uplift: 0, dated: 360000, fee: 64800, total: 2224800 })
  })
})
