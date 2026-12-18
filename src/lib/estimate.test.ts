import { describe, expect, it } from "vitest"
import { estimate } from "./estimate"

describe("price estimate", () => {
  it("prices hours at the hourly rate plus the fee", () => {
    expect(estimate({ hourlyKobo: 200000, hours: 5, feeBps: 300 })).toEqual({ base: 1000000, uplift: 0, fee: 30000, total: 1030000 })
  })
  it("prices a package with the special-needs uplift before the fee", () => {
    expect(estimate({ hourlyKobo: 300000, hours: 5, packagePriceKobo: 20000000, upliftBps: 2000, feeBps: 500 }).total).toBe(25200000)
  })
})
