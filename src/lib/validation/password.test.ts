import { describe, expect, it } from "vitest"
import { PASSWORD_RULES, isCommon, passwordStrength } from "./password"
import { containsEmailName, resetPasswordSchema, signUpSchema } from "./auth"

const ok = (password: string) => resetPasswordSchema.safeParse({ password, confirm: password }).success

describe("password rules", () => {
  it("accepts a long password with a letter and a number or symbol", () => {
    expect(ok("kola-nut-garden")).toBe(true)
    expect(ok("sunny7morning")).toBe(true)
  })

  it("refuses short, letter-only, number-only and common passwords", () => {
    expect(ok("abc123")).toBe(false)
    expect(ok("onlylettershere")).toBe(false)
    expect(ok("12345678901")).toBe(false)
    expect(ok("Password123")).toBe(false)
    expect(ok("nigeria1234")).toBe(false)
    expect(ok("a".repeat(73) + "1")).toBe(false)
  })

  it("flags repeated characters and counting runs as common", () => {
    expect(isCommon("aaaaaaaaaaaa")).toBe(true)
    expect(isCommon("1234567890")).toBe(true)
    expect(isCommon("sunny7morning")).toBe(false)
  })

  it("ticks each rule as it is met", () => {
    const met = (pw: string) => PASSWORD_RULES.filter((r) => r.test(pw)).map((r) => r.id)
    expect(met("")).toEqual([])
    expect(met("abc")).toEqual(["letter", "common"])
    expect(met("abcdefghij1")).toEqual(["length", "letter", "number", "common"])
  })

  it("rates strength from too weak to strong", () => {
    expect(passwordStrength("")).toBe(0)
    expect(passwordStrength("short1")).toBe(1)
    expect(passwordStrength("abcdefghi1")).toBe(2)
    expect(passwordStrength("abcdefghij12")).toBe(3)
    expect(passwordStrength("Kola-Nut-Garden-7")).toBe(4)
  })

  it("keeps the email name out of a new account's password", () => {
    expect(containsEmailName("grace.okafor99!", "grace.okafor@example.com")).toBe(true)
    expect(containsEmailName("sunny7morning", "grace.okafor@example.com")).toBe(false)
    const base = { role: "family", fullName: "Grace Okafor", email: "grace.okafor@example.com", phone: "+2348030000000", country: "NG" }
    expect(signUpSchema.safeParse({ ...base, password: "grace.okafor99!" }).success).toBe(false)
    expect(signUpSchema.safeParse({ ...base, password: "sunny7morning" }).success).toBe(true)
  })
})
