import { describe, expect, it } from "vitest"
import { SETTING_DEFS, buildCancellationRules, buildSetting, fromDisplay, toDisplay } from "./settings"

const def = (key: string) => {
  const d = SETTING_DEFS.find((s) => s.key === key)
  if (!d) throw new Error(key)
  return d
}

describe("settings editor conversions", () => {
  it("shows basis points as percent, kobo as naira and bytes as MB", () => {
    expect(toDisplay("percent", 2000)).toBe("20")
    expect(toDisplay("percent", 1250)).toBe("12.5")
    expect(toDisplay("naira", 1000000)).toBe("10000")
    expect(toDisplay("mb", 10485760)).toBe("10")
    expect(toDisplay("int", 24)).toBe("24")
    expect(toDisplay("text", "112")).toBe("112")
  })

  it("turns typed values back into whole stored units", () => {
    expect(fromDisplay({ label: "", kind: "percent", min: 0, max: 5000 }, "12.5")).toEqual({ ok: true, value: 1250 })
    expect(fromDisplay({ label: "", kind: "percent", min: 0, max: 5000 }, "20%")).toEqual({ ok: true, value: 2000 })
    expect(fromDisplay({ label: "", kind: "naira", min: 0, max: 10_000_000 }, "₦10,000.50")).toEqual({ ok: true, value: 1000050 })
    expect(fromDisplay({ label: "", kind: "naira", min: 0, max: 10_000_000 }, "0")).toEqual({ ok: true, value: 0 })
    expect(fromDisplay({ label: "", kind: "mb", min: 1_048_576, max: 20_971_520 }, "10")).toEqual({ ok: true, value: 10485760 })
  })

  it("refuses values outside the limits, with the limits in the message", () => {
    expect(fromDisplay(def("offer_response_hours").parts[0], "0")).toEqual({ ok: false, message: "Between 1 and 72 hours" })
    expect(fromDisplay(def("commission_bps").parts[0], "60")).toEqual({ ok: false, message: "Between 0% and 50%" })
    expect(fromDisplay(def("care_assessment_fee_kobo").parts[0], "200000")).toEqual({ ok: false, message: "Between ₦0 and ₦100,000" })
  })

  it("refuses fractions where whole numbers are needed, and too many decimals", () => {
    expect(fromDisplay(def("offer_response_hours").parts[0], "4.5").ok).toBe(false)
    expect(fromDisplay(def("commission_bps").parts[0], "12.345").ok).toBe(false)
    expect(fromDisplay(def("offer_response_hours").parts[0], "").ok).toBe(false)
    expect(fromDisplay(def("offer_response_hours").parts[0], "abc").ok).toBe(false)
  })

  it("checks text settings with their pattern", () => {
    const phone = def("coordinator_phone").parts[0]
    expect(fromDisplay(phone, "+2348012345678")).toEqual({ ok: true, value: "+2348012345678" })
    expect(fromDisplay(phone, "")).toEqual({ ok: true, value: "" })
    expect(fromDisplay(phone, "0803-ABC").ok).toBe(false)
    expect(fromDisplay(def("app_base_url").parts[0], "https://www.lovingkeepers.com").ok).toBe(true)
    expect(fromDisplay(def("app_base_url").parts[0], "https://www.lovingkeepers.com/admin").ok).toBe(false)
    expect(fromDisplay(def("app_base_url").parts[0], "http://lovingkeepers.com").ok).toBe(false)
  })

  it("builds a plain value", () => {
    expect(buildSetting(def("offer_response_hours"), { offer_response_hours: "6" }, 5)).toEqual({ ok: true, value: 6 })
  })

  it("builds an object value and keeps keys it does not edit", () => {
    const res = buildSetting(
      def("family_fee_bps"),
      { "family_fee_bps.local": "3", "family_fee_bps.international": "5.5" },
      { local: 300, international: 500, other: 1 },
    )
    expect(res).toEqual({ ok: true, value: { local: 300, international: 550, other: 1 } })
  })

  it("returns an error for each bad part", () => {
    const res = buildSetting(def("reliability"), { "reliability.strikes_to_suspend": "0", "reliability.window_days": "400" }, {})
    expect(res).toEqual({
      ok: false,
      errors: { "reliability.strikes_to_suspend": "Between 1 and 10", "reliability.window_days": "Between 7 and 365 days" },
    })
  })

  it("every setting has a label and at least one part", () => {
    for (const d of SETTING_DEFS) {
      expect(d.label.length).toBeGreaterThan(2)
      expect(d.parts.length).toBeGreaterThan(0)
    }
    expect(SETTING_DEFS.some((d) => d.key === "payment_mode")).toBe(false)
  })
})

describe("cancellation rules", () => {
  const current = { family: [], caregiver: { refund_bps: 10000, strikes: 1 } }

  it("sorts from most notice to least and keeps the caregiver part", () => {
    const res = buildCancellationRules(
      [
        { hours: "0", share: "50" },
        { hours: "24", share: "0" },
        { hours: "5", share: "25" },
      ],
      current,
    )
    expect(res).toEqual({
      ok: true,
      value: {
        family: [
          { min_hours_before: 24, caregiver_share_bps: 0 },
          { min_hours_before: 5, caregiver_share_bps: 2500 },
          { min_hours_before: 0, caregiver_share_bps: 5000 },
        ],
        caregiver: { refund_bps: 10000, strikes: 1 },
      },
    })
  })

  it("refuses repeated hours, a falling share and a missing 0-hour rule", () => {
    expect(
      buildCancellationRules(
        [
          { hours: "24", share: "0" },
          { hours: "24", share: "10" },
          { hours: "0", share: "50" },
        ],
        current,
      ),
    ).toMatchObject({
      ok: false,
      message: "Two rules have the same number of hours",
    })
    expect(
      buildCancellationRules(
        [
          { hours: "24", share: "50" },
          { hours: "0", share: "20" },
        ],
        current,
      ),
    ).toMatchObject({
      ok: false,
      message: "A later cancellation cannot give the caregiver less than an earlier one",
    })
    expect(
      buildCancellationRules(
        [
          { hours: "24", share: "0" },
          { hours: "2", share: "50" },
        ],
        current,
      ),
    ).toMatchObject({
      ok: false,
      message: "Include a rule for 0 hours (late cancellations and no-shows)",
    })
    expect(buildCancellationRules([], current)).toMatchObject({ ok: false })
  })

  it("points at the bad cell", () => {
    expect(buildCancellationRules([{ hours: "x", share: "120" }], current)).toEqual({
      ok: false,
      errors: { "rule.0.hours": "Enter a whole number", "rule.0.share": "Between 0% and 100%" },
    })
  })
})
