import { describe, expect, it } from "vitest"
import { csvCell, parseWaitlistFilters } from "./waitlist"

describe("csvCell", () => {
  it("quotes values and doubles quotes", () => {
    expect(csvCell('Ada "Mama" Okafor')).toBe('"Ada ""Mama"" Okafor"')
    expect(csvCell(["companionship", "childcare"])).toBe('"companionship; childcare"')
    expect(csvCell(null)).toBe('""')
  })
  it("keeps phone numbers but defuses formulas", () => {
    expect(csvCell("+2348031234567")).toBe('"+2348031234567"')
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`)
    expect(csvCell("+SUM(A1)")).toBe(`"'+SUM(A1)"`)
    expect(csvCell("@cmd")).toBe(`"'@cmd"`)
  })
})

describe("parseWaitlistFilters", () => {
  it("falls back for unknown values", () => {
    expect(parseWaitlistFilters({ status: "hacked", service: "Robert'); drop", certs: "x" })).toEqual({ status: "all", state: "", service: "", q: "", certs: "all" })
    expect(parseWaitlistFilters({ status: "invited", state: "Oyo", service: "childcare", q: " ada ", certs: "ready" })).toEqual({
      status: "invited",
      state: "Oyo",
      service: "childcare",
      q: "ada",
      certs: "ready",
    })
  })
})
