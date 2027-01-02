import { describe, expect, it } from "vitest"
import { greeting } from "./greeting"

// 09:00 UTC is 10:00 in Lagos.
const at = (iso: string) => new Date(iso)
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }

describe("greeting", () => {
  it("uses the first name only", () => {
    expect(greeting({ name: "Maritha Miracle", now: at("2027-03-03T09:00:00Z"), urgent: 0, open: 2, random: () => 0 })).toContain("Maritha")
    expect(greeting({ name: "Maritha Miracle", now: at("2027-03-03T09:00:00Z"), urgent: 0, open: 2, random: () => 0 })).not.toContain("Miracle")
  })

  it("puts urgent work first", () => {
    const g = greeting({ name: "Ada", now: at("2027-03-03T09:00:00Z"), urgent: 2, open: 5, random: () => 0 })
    expect(g).toMatch(/2 urgent things need you/)
  })

  it("greets a public holiday", () => {
    const g = greeting({ name: "Ada", now: at("2027-06-12T09:00:00Z"), urgent: 0, open: 1, holiday: "Democracy Day", random: () => 0 })
    expect(g).toBe("Happy Democracy Day, Ada!")
  })

  it("knows the time of day in Lagos", () => {
    // 23:30 UTC is 00:30 in Lagos; the first pool is the time of day.
    expect(greeting({ name: "Ada", now: at("2027-03-03T23:30:00Z"), urgent: 0, open: 1, random: () => 0 })).toMatch(/midnight oil/)
  })

  it("mentions the season sometimes", () => {
    // Pools on a Wednesday in January: time, time, season → index 2 is the season.
    const g = greeting({ name: "Ada", now: at("2027-01-20T09:00:00Z"), urgent: 0, open: 1, random: seq(0.7, 0) })
    expect(g).toMatch(/Harmattan|Dusty/)
  })

  it("always gives a short line", () => {
    for (let i = 0; i < 200; i++) {
      const now = new Date(Date.UTC(2027, i % 12, (i % 28) + 1, i % 24))
      const g = greeting({ name: "Ada", now, urgent: i % 5 === 0 ? 1 : 0, open: i % 10, holiday: i % 17 === 0 ? "Eid al-Fitr" : null })
      expect(g.length).toBeGreaterThan(5)
      expect(g.length).toBeLessThanOrEqual(70)
    }
  })
})
