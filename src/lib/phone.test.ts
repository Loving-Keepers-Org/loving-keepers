import { describe, expect, it } from "vitest"
import { maskPhone, normalisePhone } from "./phone"

describe("normalisePhone", () => {
  it("accepts Nigerian numbers in the usual ways", () => {
    expect(normalisePhone("08031234567")).toBe("+2348031234567")
    expect(normalisePhone("0803 123 4567")).toBe("+2348031234567")
    expect(normalisePhone("2348031234567")).toBe("+2348031234567")
    expect(normalisePhone("+234 803 123 4567")).toBe("+2348031234567")
    expect(normalisePhone("8031234567")).toBe("+2348031234567")
  })
  it("accepts diaspora numbers with a country code", () => {
    expect(normalisePhone("+44 7700 900123")).toBe("+447700900123")
    expect(normalisePhone("+1 (202) 555-0143")).toBe("+12025550143")
  })
  it("rejects numbers that cannot be right", () => {
    expect(normalisePhone("")).toBeNull()
    expect(normalisePhone("0803123")).toBeNull()
    expect(normalisePhone("+2340031234567")).toBeNull()
    expect(normalisePhone("447700900123")).toBeNull() // UK without + is ambiguous
  })
})

describe("maskPhone", () => {
  it("keeps the country code and last three digits", () => {
    expect(maskPhone("+2348031234567")).toBe("+234 ••• ••• 567")
  })
})
