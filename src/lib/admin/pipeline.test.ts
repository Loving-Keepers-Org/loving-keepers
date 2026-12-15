import { describe, expect, it } from "vitest"
import { isForward, MOVES, needsReason } from "./pipeline"

describe("pipeline moves", () => {
  it("only offers the moves the database allows", () => {
    expect(MOVES.applied).toEqual(["checks", "rejected"])
    expect(MOVES.interview).toContain("approved")
    expect(MOVES.applied).not.toContain("approved")
    expect(MOVES.rejected).toEqual([])
  })
  it("treats the next stage as the main action", () => {
    expect(isForward("checks", "interview")).toBe(true)
    expect(isForward("checks", "applied")).toBe(false)
    expect(isForward("approved", "suspended")).toBe(false)
  })
  it("asks for a reason before rejecting or suspending", () => {
    expect(needsReason("rejected")).toBe(true)
    expect(needsReason("suspended")).toBe(true)
    expect(needsReason("approved")).toBe(false)
  })
})
