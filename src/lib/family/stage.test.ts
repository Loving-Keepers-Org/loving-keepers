import { describe, expect, it } from "vitest"
import { requestStage, stageStep } from "./stage"

const base = { status: "requested" as const, reviewStartedAt: null, openQuestion: false }

describe("requestStage", () => {
  it("starts as received, then under review once a coordinator starts", () => {
    expect(requestStage(base)).toBe("received")
    expect(requestStage({ ...base, reviewStartedAt: "2027-01-02T09:00:00Z" })).toBe("under_review")
  })
  it("shows an unanswered question before anything else on an open request", () => {
    expect(requestStage({ ...base, openQuestion: true })).toBe("info_needed")
    expect(requestStage({ ...base, status: "shortlisted", openQuestion: true })).toBe("info_needed")
    expect(requestStage({ ...base, status: "shortlisted" })).toBe("choose")
  })
  it("follows the booking once a caregiver is chosen", () => {
    expect(requestStage({ ...base, status: "booked", bookingStatus: "awaiting_payment" })).toBe("awaiting_payment")
    expect(requestStage({ ...base, status: "booked", bookingStatus: "review_window" })).toBe("care_finished")
    expect(requestStage({ ...base, status: "booked", bookingStatus: "completed" })).toBe("completed")
    expect(requestStage({ ...base, status: "booked", bookingStatus: "cancelled" })).toBe("cancelled")
    expect(requestStage({ ...base, status: "booked", openQuestion: true, bookingStatus: "confirmed" })).toBe("confirmed")
  })
  it("ends at no match or cancelled", () => {
    expect(requestStage({ ...base, status: "no_match", openQuestion: true })).toBe("no_match")
    expect(requestStage({ ...base, status: "cancelled" })).toBe("cancelled")
  })
})

describe("stageStep", () => {
  it("places each stage on the progress list", () => {
    expect(stageStep("received")).toBe(0)
    expect(stageStep("info_needed")).toBe(1)
    expect(stageStep("in_progress")).toBe(4)
    expect(stageStep("completed")).toBe(5)
    expect(stageStep("no_match")).toBe(-1)
  })
})
