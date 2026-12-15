import { describe, expect, it } from "vitest"
import { homeFor, isStaff, safeNextPath } from "./roles"

describe("homeFor", () => {
  it("sends each role to its own dashboard", () => {
    expect(homeFor("family")).toBe("/family")
    expect(homeFor("caregiver")).toBe("/caregiver")
    expect(homeFor("coordinator")).toBe("/admin")
    expect(homeFor("admin")).toBe("/admin")
  })
  it("knows who is staff", () => {
    expect(isStaff("coordinator")).toBe(true)
    expect(isStaff("family")).toBe(false)
  })
})

describe("safeNextPath", () => {
  it("allows same-site paths only", () => {
    expect(safeNextPath("/family/bookings")).toBe("/family/bookings")
    expect(safeNextPath("//evil.example")).toBeNull()
    expect(safeNextPath("/\\evil.example")).toBeNull()
    expect(safeNextPath("https://evil.example")).toBeNull()
    expect(safeNextPath(undefined)).toBeNull()
  })
})
