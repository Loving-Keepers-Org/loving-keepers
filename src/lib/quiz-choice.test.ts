import { describe, expect, it } from "vitest"
import { QUIZ_CHOICE_MAX_AGE_MS, readQuizChoice } from "./quiz-choice"

const now = 1_800_000_000_000
const good = { serviceCode: "childcare", mode: "package", packageCode: "childcare_weekly", hours: 5, savedAt: now - 1000 }

describe("saved quiz answers", () => {
  it("reads a recent, well-formed answer", () => {
    expect(readQuizChoice(JSON.stringify(good), now)).toEqual(good)
  })
  it("ignores old, malformed or missing answers", () => {
    expect(readQuizChoice(null, now)).toBeNull()
    expect(readQuizChoice("not json", now)).toBeNull()
    expect(readQuizChoice(JSON.stringify({ ...good, savedAt: now - QUIZ_CHOICE_MAX_AGE_MS - 1 }), now)).toBeNull()
    expect(readQuizChoice(JSON.stringify({ ...good, mode: "live_in" }), now)).toBeNull()
    expect(readQuizChoice(JSON.stringify({ ...good, serviceCode: "" }), now)).toBeNull()
  })
})
