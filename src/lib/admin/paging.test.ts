import { describe, expect, it } from "vitest"
import { pageHref, pageWindow, paging } from "./paging"

describe("paging", () => {
  it("reads the page from the address safely", () => {
    expect(paging("3")).toEqual({ page: 3, size: 25, from: 50, to: 74 })
    expect(paging(undefined).page).toBe(1)
    expect(paging("-2").page).toBe(1)
    expect(paging("abc").page).toBe(1)
    expect(paging("999999").page).toBe(1)
    expect(paging("2", 10)).toEqual({ page: 2, size: 10, from: 10, to: 19 })
  })

  it("keeps filters when changing page", () => {
    expect(pageHref("/admin/bookings", { status: "confirmed", area: null, page: "4" }, 2)).toBe("/admin/bookings?status=confirmed&page=2")
    expect(pageHref("/admin/people", { q: "ada" }, 1)).toBe("/admin/people?q=ada")
    expect(pageHref("/admin/people", {}, 1)).toBe("/admin/people")
  })

  it("shows a short window of page numbers", () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageWindow(5, 20)).toEqual([1, null, 4, 5, 6, null, 20])
    expect(pageWindow(1, 20)).toEqual([1, 2, null, 20])
    expect(pageWindow(20, 20)).toEqual([1, null, 19, 20])
  })
})
