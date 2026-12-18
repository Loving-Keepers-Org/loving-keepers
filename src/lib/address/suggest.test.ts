import { describe, expect, it } from "vitest"
import { areaFor, withinNigeriaBounds, toSuggestions } from "./suggest"

const areas = [
  { id: "lekki", centre_lat: 6.4474, centre_lng: 3.4723, radius_km: 12 },
  { id: "ikeja", centre_lat: 6.596, centre_lng: 3.353, radius_km: 8 },
  { id: "none", centre_lat: null, centre_lng: null, radius_km: null },
]

describe("address suggestions", () => {
  it("accepts coordinates across Nigeria and rejects invalid or distant points", () => {
    expect(withinNigeriaBounds(6.45, 3.47)).toBe(true)
    expect(withinNigeriaBounds(9.07, 7.49)).toBe(true) // Abuja
    expect(withinNigeriaBounds(11.85, 13.16)).toBe(true) // Maiduguri
    expect(withinNigeriaBounds(4.82, 7.05)).toBe(true) // Port Harcourt
    expect(withinNigeriaBounds(51.5, -0.12)).toBe(false)
    expect(withinNigeriaBounds(null, 3.4)).toBe(false)
    expect(withinNigeriaBounds(Number.NaN, 3.4)).toBe(false)
  })

  it("picks the nearest area whose circle holds the point", () => {
    expect(areaFor(6.44, 3.47, areas)).toBe("lekki")
    expect(areaFor(6.6, 3.35, areas)).toBe("ikeja")
    expect(areaFor(6.45, 2.9, areas)).toBeNull() // Badagry way, outside both
  })

  it("cleans Geoapify results", () => {
    const out = toSuggestions(
      [
        { place_id: "a", address_line1: "12 Admiralty Way", address_line2: "Lekki Phase 1, Lagos, Nigeria", lat: 6.44, lon: 3.47, country_code: "ng" },
        { place_id: "b", address_line1: "12 Admiralty Way", address_line2: "Lekki Phase 1, Lagos, Nigeria", lat: 6.44, lon: 3.47, country_code: "ng" },
        { place_id: "c", address_line1: "Wuse 2", address_line2: "Abuja, Nigeria", lat: 9.07, lon: 7.49, country_code: "ng" },
        { place_id: "d", address_line1: "", lat: 6.5, lon: 3.4, country_code: "ng" },
        { place_id: "e", address_line1: "Garoua", lat: 9.3, lon: 13.4, country_code: "cm" },
      ],
      areas,
    )
    expect(out).toEqual([
      { id: "a", line1: "12 Admiralty Way", line2: "Lekki Phase 1, Lagos", text: "12 Admiralty Way, Lekki Phase 1, Lagos", lat: 6.44, lng: 3.47, areaId: "lekki" },
      { id: "c", line1: "Wuse 2", line2: "Abuja", text: "Wuse 2, Abuja", lat: 9.07, lng: 7.49, areaId: null },
    ])
  })
})
