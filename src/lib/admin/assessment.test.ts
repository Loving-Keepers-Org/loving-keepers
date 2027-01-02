import { describe, expect, it } from "vitest"
import { evaluate, INTERVIEW_QUESTIONS, PRACTICAL_STATIONS, sheetFor, sheetSchema, summarise, SHEET_VERSION, type Sheet } from "./assessment"

function sheet(kind: Sheet["kind"], services: string[], score: (key: string) => 1 | 2 | 3 | null, redFlags: string[] = []): Sheet {
  const items = Object.fromEntries(sheetFor(kind, services).map((i) => [i.key, { score: score(i.key), evidence: "" }]))
  return { version: SHEET_VERSION, kind, services, items, redFlags }
}

describe("assessment sheets", () => {
  it("gives everyone the core items and adds the ones for their services", () => {
    const core = sheetFor("practical", [])
    expect(core.map((i) => i.key)).toEqual(["hygiene", "emergency", "handover", "bls"])
    const baby = sheetFor("practical", ["postpartum"]).map((i) => i.key)
    expect(baby).toEqual(expect.arrayContaining(["baby_handling", "safe_sleep", "bottle"]))
    expect(baby).not.toContain("moving")
    expect(sheetFor("interview", ["appointment_accompaniment"]).map((i) => i.key)).toContain("ward")
  })

  it("uses unique keys", () => {
    for (const list of [INTERVIEW_QUESTIONS, PRACTICAL_STATIONS]) expect(new Set(list.map((i) => i.key)).size).toBe(list.length)
  })

  it("is incomplete until every item is scored", () => {
    const e = evaluate(sheet("interview", ["childcare"], (k) => (k === "background" ? null : 3)))
    expect(e.outcome).toBe("incomplete")
    expect(e.scored).toBe(e.total - 1)
  })

  it("passes a fully scored interview with no concerns", () => {
    expect(evaluate(sheet("interview", ["childcare"], () => 2)).outcome).toBe("pass")
  })

  it("fails an interview with a concerning answer or a red flag", () => {
    expect(evaluate(sheet("interview", [], (k) => (k === "limits" ? 1 : 3))).outcome).toBe("fail")
    const flagged = evaluate(sheet("interview", [], () => 3, ["side_deals"]))
    expect(flagged.outcome).toBe("fail")
    expect(flagged.reasons[0]).toMatch(/side arrangements/)
  })

  it("fails a practical when a core safety task fails", () => {
    expect(evaluate(sheet("practical", ["childcare"], (k) => (k === "emergency" ? 1 : 3))).outcome).toBe("fail")
  })

  it("passes a practical with a failed service task, and names the service to leave out", () => {
    const e = evaluate(sheet("practical", ["companionship", "postpartum"], (k) => (k === "safe_sleep" ? 1 : 3)))
    expect(e.outcome).toBe("pass")
    expect(e.servicesAtRisk).toEqual(["postpartum"])
  })

  it("notes coaching on a pass", () => {
    const e = evaluate(sheet("practical", [], (k) => (k === "handover" ? 2 : 3)))
    expect(e.outcome).toBe("pass")
    expect(e.reasons).toEqual(["Written handover: needs coaching"])
    expect(summarise(sheet("practical", [], (k) => (k === "handover" ? 2 : 3)), e)).toMatch(/^Scored 4 of 4: 0 fail, 1 needs coaching, 3 pass\./)
  })

  it("rejects unknown red flags and bad scores", () => {
    const base = sheet("interview", [], () => 3)
    expect(sheetSchema.safeParse(base).success).toBe(true)
    expect(sheetSchema.safeParse({ ...base, redFlags: ["made_up"] }).success).toBe(false)
    expect(sheetSchema.safeParse({ ...base, items: { background: { score: 4, evidence: "" } } }).success).toBe(false)
  })
})
