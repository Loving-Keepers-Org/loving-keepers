import { describe, expect, it } from "vitest"
import { VISIT_TASKS, incidentSchema, incidentSeverity, tasksForService, visitLogFlags, visitLogSchema } from "./visit-log"

const log = {
  tasks: ["company", "meals"],
  ate: "good",
  drank: "good",
  mood: "good",
  medicine: "not_due",
  changed: false,
  changeDetails: "",
  summary: "Lunch, a short walk and a chat about her grandchildren",
  followUp: "",
  hadIncident: false,
}

const report = {
  category: "fall",
  occurredAt: "2026-12-31T10:15:00.000Z",
  where: "Bathroom",
  what: "She slipped on the wet floor getting out of the shower",
  injured: false,
  injuryDetails: "",
  action: "Helped her up and sat her down",
  told: ["family"],
  witnesses: "",
  severity: "low",
}

describe("visit log", () => {
  it("accepts a complete log", () => {
    expect(visitLogSchema.safeParse(log).success).toBe(true)
  })

  it("needs a task, every answer and a real summary", () => {
    const r = visitLogSchema.safeParse({ ...log, tasks: [], mood: undefined, summary: "Fine" })
    expect(r.success).toBe(false)
    const paths = r.error!.issues.map((i) => i.path[0])
    expect(paths).toEqual(expect.arrayContaining(["tasks", "mood", "summary"]))
  })

  it("needs details when something was different", () => {
    const r = visitLogSchema.safeParse({ ...log, changed: true, changeDetails: "" })
    expect(r.error?.issues[0].path).toEqual(["changeDetails"])
  })

  it("refuses unknown tasks", () => {
    expect(visitLogSchema.safeParse({ ...log, tasks: ["juggling"] }).success).toBe(false)
  })

  it("offers tasks that suit the service", () => {
    const child = tasksForService("childcare").map((t) => t.code)
    expect(child).toContain("school_run")
    expect(child).not.toContain("medicine_reminder")
    expect(tasksForService("companionship").map((t) => t.code)).toContain("medicine_reminder")
    expect(tasksForService("unknown")).toHaveLength(VISIT_TASKS.length)
  })

  it("flags what a coordinator should see", () => {
    expect(visitLogFlags({ ate: "good", drank: "good", mood: "good", medicine: "taken", changed: false })).toEqual([])
    expect(visitLogFlags({ ate: "none", drank: "poor", mood: "unwell", medicine: "refused", changed: true, had_incident: true })).toHaveLength(6)
  })
})

describe("incident report", () => {
  it("accepts a complete report", () => {
    expect(incidentSchema.safeParse(report).success).toBe(true)
  })

  it("needs injury details when someone was hurt", () => {
    const r = incidentSchema.safeParse({ ...report, injured: true })
    expect(r.error?.issues[0].path).toEqual(["injuryDetails"])
  })

  it("needs a real description and what was done", () => {
    const r = incidentSchema.safeParse({ ...report, what: "Fell", action: "" })
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["what", "action"]))
  })

  it("treats injuries, safeguarding and missing people as serious", () => {
    expect(incidentSeverity({ severity: "low", injured: true, category: "fall" })).toBe("high")
    expect(incidentSeverity({ severity: "low", injured: false, category: "safeguarding" })).toBe("high")
    expect(incidentSeverity({ severity: "medium", injured: false, category: "property" })).toBe("medium")
  })
})
