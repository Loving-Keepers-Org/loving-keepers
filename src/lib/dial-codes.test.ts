import { describe, expect, it } from "vitest"
import { normalisePhone } from "@/lib/phone"
import { ALL_DIAL, formatPhone, joinPhone, splitPhone } from "./dial-codes"

const ng = ALL_DIAL.find((c) => c.iso === "NG")!
const gb = ALL_DIAL.find((c) => c.iso === "GB")!
const us = ALL_DIAL.find((c) => c.iso === "US")!

describe("dial codes", () => {
  it("drops the leading 0 people write at home", () => {
    expect(joinPhone(ng, "0803 123 4567")).toBe("+2348031234567")
    expect(joinPhone(gb, "07700 900123")).toBe("+447700900123")
    expect(normalisePhone(joinPhone(ng, "0803 123 4567"))).toBe("+2348031234567")
  })
  it("keeps numbers that have no trunk 0", () => {
    expect(joinPhone(us, "201 555 0123")).toBe("+12015550123")
  })
  it("is empty until digits are typed", () => {
    expect(joinPhone(ng, "  ")).toBe("")
  })
  it("splits a saved number back into country and number", () => {
    expect(splitPhone("+447700900123")).toMatchObject({ country: { iso: "GB" }, national: "7700900123" })
    expect(splitPhone("+12015550123", "CA").country.iso).toBe("CA")
    expect(splitPhone("+12015550123", "NG").country.iso).toBe("US")
    expect(splitPhone("0803 123 4567")).toMatchObject({ country: { iso: "NG" }, national: "0803 123 4567" })
  })
  it("prefers the longest matching code", () => {
    expect(splitPhone("+353850123456").country.iso).toBe("IE")
  })
  it("formats for display", () => {
    expect(formatPhone("+2348031234567")).toBe("+234 8031234567")
  })
})
