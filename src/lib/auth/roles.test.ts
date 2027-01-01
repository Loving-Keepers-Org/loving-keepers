import { describe, expect, it } from "vitest"
import { homeFor, isStaff, safeNextPath } from "./roles"

describe("homeFor", () => {
  it("sends each role to its own dashboard", () => {
    expect(homeFor("family")).toBe("/account")
    expect(homeFor("caregiver")).toBe("/caregiver")
    expect(homeFor("admin")).toBe("/admin")
  })
  it("knows who is staff", () => {
    expect(isStaff("admin")).toBe(true)
    expect(isStaff("coordinator")).toBe(false)
    expect(isStaff("family")).toBe(false)
  })
})

describe("safeNextPath", () => {
  it("allows same-site paths only", () => {
    expect(safeNextPath("/account/bookings")).toBe("/account/bookings")
    expect(safeNextPath("//evil.example")).toBeNull()
    expect(safeNextPath("/\\evil.example")).toBeNull()
    expect(safeNextPath("https://evil.example")).toBeNull()
    expect(safeNextPath(undefined)).toBeNull()
  })
})
