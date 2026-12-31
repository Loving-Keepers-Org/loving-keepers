import { describe, expect, it } from "vitest"
import { includesSpecialNeeds, isCarePackage, serviceParts } from "./care-packages"

describe("care packages", () => {
  it("stand for the services they include", () => {
    expect(serviceParts("home_support")).toEqual(["personal_care", "domestic_help"])
    expect(serviceParts("childcare")).toEqual(["childcare"])
    expect(serviceParts(null)).toEqual([])
  })
  it("carry special-needs rules only when they include special-needs care", () => {
    expect(includesSpecialNeeds("special_needs_companion")).toBe(true)
    expect(includesSpecialNeeds("special_needs_family")).toBe(true)
    expect(includesSpecialNeeds("home_support")).toBe(false)
  })
  it("are told apart from single services", () => {
    expect(isCarePackage("parent_care_plan")).toBe(true)
    expect(isCarePackage("companionship")).toBe(false)
  })
})
