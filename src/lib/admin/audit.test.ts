import { describe, expect, it } from "vitest"
import { changes, entitiesFor, entityHref, lagosDayStart, parseAuditFilters } from "./audit"

describe("audit log viewer", () => {
  it("lists only the fields that changed, ignoring timestamps", () => {
    expect(
      changes({ id: "x", key: "min_hours", value: 5, updated_at: "a" }, { id: "x", key: "min_hours", value: 6, updated_at: "b" }),
    ).toEqual([{ field: "value", before: "5", after: "6" }])
  })

  it("compares objects by content", () => {
    expect(changes({ value: { local: 300 } }, { value: { local: 300 } })).toEqual([])
    expect(changes({ value: { local: 300 } }, { value: { local: 350 } })).toEqual([
      { field: "value", before: '{"local":300}', after: '{"local":350}' },
    ])
  })

  it("shows inserts and deletes against empty", () => {
    expect(changes(null, { name: "Ikeja", active: true })).toEqual([
      { field: "name", before: "empty", after: "Ikeja" },
      { field: "active", before: "empty", after: "true" },
    ])
    expect(changes({ caregiver_id: "c1" }, null)).toEqual([{ field: "caregiver id", before: "c1", after: "empty" }])
  })

  it("shortens long values", () => {
    const [c] = changes({ notes: "" }, { notes: "x".repeat(400) })
    expect(c.after.length).toBe(160)
  })

  it("links records to their console page", () => {
    expect(entityHref("bookings", "b1", {})).toBe("/admin/bookings/b1")
    expect(entityHref("payouts", "p1", { booking_id: "b1" })).toBe("/admin/bookings/b1")
    expect(entityHref("settings", "s1", {})).toBe("/admin/settings")
    expect(entityHref("profiles", "p1", {})).toBeNull()
  })

  it("ignores unknown filter values", () => {
    expect(parseAuditFilters({ entity: "pg_authid", actor: "'; drop", from: "yesterday", page: "-3" })).toEqual({
      entity: null,
      actor: null,
      from: null,
      to: null,
      page: 1,
    })
    expect(parseAuditFilters({ entity: "Money", actor: "system", from: "2026-12-01", to: "2026-12-31", page: "2" })).toMatchObject({
      entity: "Money",
      actor: "system",
      page: 2,
    })
    expect(entitiesFor("Money")).toContain("refunds")
    expect(entitiesFor("settings")).toEqual(["settings"])
  })

  it("uses Lagos days", () => {
    expect(lagosDayStart("2026-12-25")).toBe("2026-12-24T23:00:00.000Z")
    expect(lagosDayStart("2026-12-31", 1)).toBe("2026-12-31T23:00:00.000Z")
  })
})
