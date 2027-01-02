// Page-by-page loading for admin lists: the page number lives in the address (?page=3), so a page
// can be bookmarked or shared, and the database returns only that page plus the total count.

export const PAGE_SIZE = 25

export type Paging = { page: number; size: number; from: number; to: number }

export function paging(raw: unknown, size = PAGE_SIZE): Paging {
  const n = typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : 1
  const page = Math.min(Math.max(n, 1), 10_000)
  return { page, size, from: (page - 1) * size, to: page * size - 1 }
}

/** The address of another page of the same list, keeping every other filter. */
export function pageHref(path: string, params: Record<string, string | null | undefined>, page: number): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v && k !== "page") q.set(k, v)
  if (page > 1) q.set("page", String(page))
  const s = q.toString()
  return s ? `${path}?${s}` : path
}

/** Page numbers to show around the current one, with null for a gap: 1 … 4 5 6 … 20. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages))
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push(null)
    out.push(p)
  })
  return out
}
