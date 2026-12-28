import { describe, expect, it } from "vitest"
import { areaReadiness, distanceKm, familyLikelyCovered, type AreaLite } from "./areas"

const area = (over: Partial<AreaLite>): AreaLite => ({
  id: "a1",
  name: "Wuse and Maitama",
  city: "Abuja",
  state: "FCT Abuja",
  active: false,
  recruiting: true,
  lat: 9.0765,
  lng: 7.4986,
  radiusKm: 8,
  ...over,
})

describe("area readiness", () => {
  it("marks a recruiting area ready once enough caregivers are approved", () => {
    const [s] = areaReadiness({
      areas: [area({})],
      caregivers: [
        { status: "approved", homeAreaId: "a1" },
        { status: "approved", homeAreaId: "a1" },
        { status: "approved", homeAreaId: "a1" },
        { status: "checks", homeAreaId: "a1" },
      ],
      caregiverWaitlist: [],
      families: [],
      threshold: 3,
    })
    expect(s.status).toBe("ready")
    expect(s.areas[0]).toMatchObject({ approved: 3, applying: 1, stage: "recruiting", ready: true, thin: false })
  })

  it("flags open areas with too few caregivers, and counts interest where nothing is open", () => {
    const states = areaReadiness({
      areas: [area({ id: "l1", name: "Ikeja", city: "Lagos", state: "Lagos", active: true, recruiting: false })],
      caregivers: [{ status: "approved", homeAreaId: "l1" }],
      caregiverWaitlist: [
        { state: "Oyo", area: "Bodija", status: "new" },
        { state: "Oyo", area: "bodija ", status: "invited" },
        { state: "Oyo", area: "Ring Road", status: "not_suitable" },
      ],
      families: [{ id: "f1", state: "Oyo", area: "Ibadan", lat: null, lng: null, status: "waiting" }, { id: "f2", state: "Oyo", area: "Bodija", lat: null, lng: null, status: "notified" }],
      threshold: 3,
    })
    expect(states.map((s) => [s.state, s.status])).toEqual([
      ["Oyo", "interest"],
      ["Lagos", "open"],
    ])
    expect(states[0]).toMatchObject({ caregiversWaiting: 2, familiesWaiting: 1, towns: ["Bodija", "Ibadan"] })
    expect(states[1].areas[0].thin).toBe(true)
  })
})

describe("which waiting families an area covers", () => {
  it("uses the map position when known", () => {
    expect(familyLikelyCovered({ id: "f", state: "FCT Abuja", area: "Garki", lat: 9.08, lng: 7.5, status: "waiting" }, area({}))).toBe(true)
    expect(familyLikelyCovered({ id: "f", state: "FCT Abuja", area: "Kubwa", lat: 9.16, lng: 7.33, status: "waiting" }, area({}))).toBe(false)
  })
  it("otherwise matches the town they typed against the area's name or city", () => {
    expect(familyLikelyCovered({ id: "f", state: "FCT Abuja", area: "Maitama, near the park", lat: null, lng: null, status: "waiting" }, area({}))).toBe(true)
    expect(familyLikelyCovered({ id: "f", state: "FCT Abuja", area: "Gwagwalada", lat: null, lng: null, status: "waiting" }, area({}))).toBe(false)
    expect(familyLikelyCovered({ id: "f", state: "Lagos", area: "Maitama", lat: null, lng: null, status: "waiting" }, area({}))).toBe(false)
  })
  it("measures distance in kilometres", () => {
    const km = distanceKm(6.5244, 3.3792, 9.0765, 7.3986) // Lagos to Abuja, about 525 km in a straight line
    expect(km).toBeGreaterThan(515)
    expect(km).toBeLessThan(535)
  })
})
