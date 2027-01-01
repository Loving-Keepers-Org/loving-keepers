import { describe, expect, it } from "vitest"
import { lgaActivity, type LgaLite } from "./areas"

const lga = (over: Partial<LgaLite>): LgaLite => ({ id: "a1", name: "Ibadan North", state: "Oyo", active: false, autoOpen: true, openedAt: null, ...over })

describe("LGA activity", () => {
  it("counts caregivers and waiting people per LGA, and how many more it needs to open", () => {
    const [oyo] = lgaActivity({
      areas: [lga({}), lga({ id: "a2", name: "Ibadan South-West" })],
      caregivers: [
        { status: "approved", homeAreaId: "a1" },
        { status: "checks", homeAreaId: "a1" },
        { status: "suspended", homeAreaId: "a1" },
      ],
      caregiverWaitlist: [
        { state: "Oyo", area: "Ibadan North", status: "new" },
        { state: "Oyo", area: "ibadan north ", status: "not_suitable" },
      ],
      families: [
        { areaId: "a1", state: "Oyo", area: "Ibadan North", status: "waiting" },
        { areaId: "a1", state: "Oyo", area: "Ibadan North", status: "notified" },
      ],
      threshold: 2,
    })
    expect(oyo.lgas).toHaveLength(1)
    expect(oyo.lgas[0]).toMatchObject({ approved: 1, applying: 1, familiesWaiting: 1, caregiversWaiting: 1, stage: "closed", toOpen: 1, short: false })
  })

  it("shows open and paused LGAs even when quiet, and flags open ones that are short", () => {
    const groups = lgaActivity({
      areas: [
        lga({ id: "l1", name: "Ikeja", state: "Lagos", active: true }),
        lga({ id: "l2", name: "Epe", state: "Lagos", autoOpen: false }),
        lga({ id: "k1", name: "Nasarawa", state: "Kano" }),
      ],
      caregivers: [{ status: "approved", homeAreaId: "l1" }],
      caregiverWaitlist: [],
      families: [{ areaId: null, state: "Kano", area: "Nasarawa", status: "waiting" }],
      threshold: 2,
    })
    expect(groups.map((g) => g.state)).toEqual(["Lagos", "Kano"])
    expect(groups[0].lgas.map((l) => [l.area.name, l.stage, l.short])).toEqual([
      ["Ikeja", "open", true],
      ["Epe", "paused", false],
    ])
    expect(groups[1].lgas[0].familiesWaiting).toBe(1)
  })
})
