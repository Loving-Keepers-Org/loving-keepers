import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"
import { pageHref, pageWindow } from "@/lib/admin/paging"

// "Showing 26–50 of 312" with previous, next and page numbers. Links, so it works without
// JavaScript and each page has its own address.

export function Pager({ path, params, page, size, total, noun = "results" }: { path: string; params: Record<string, string | null | undefined>; page: number; size: number; total: number; noun?: string }) {
  if (total === 0) return null
  const pages = Math.max(1, Math.ceil(total / size))
  const first = Math.min((page - 1) * size + 1, total)
  const last = Math.min(page * size, total)
  const href = (p: number) => pageHref(path, params, p)
  const btn = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 font-bold tabular-nums focus-visible:outline-3 focus-visible:outline-ring"
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground" aria-live="polite">
        {page > pages ? `Page ${page} is past the end` : `Showing ${first.toLocaleString("en-NG")}–${last.toLocaleString("en-NG")} of ${total.toLocaleString("en-NG")} ${noun}`}
      </p>
      {pages > 1 && (
        <ul className="flex flex-wrap items-center gap-1">
          <li>
            {page > 1 ? (
              <Link href={href(Math.min(page - 1, pages))} className={cn(btn, "gap-1 hover:bg-mist")} rel="prev"><ChevronLeft aria-hidden className="size-4" />Previous</Link>
            ) : (
              <span aria-disabled className={cn(btn, "gap-1 text-muted-foreground/60")}><ChevronLeft aria-hidden className="size-4" />Previous</span>
            )}
          </li>
          {pageWindow(Math.min(page, pages), pages).map((p, i) =>
            p === null ? (
              <li key={`gap${i}`} aria-hidden className="px-1 text-muted-foreground">…</li>
            ) : (
              <li key={p} className="hidden sm:block">
                <Link href={href(p)} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`} className={cn(btn, p === page ? "bg-foreground text-white" : "hover:bg-mist")}>{p}</Link>
              </li>
            ),
          )}
          <li>
            {page < pages ? (
              <Link href={href(page + 1)} className={cn(btn, "gap-1 hover:bg-mist")} rel="next">Next<ChevronRight aria-hidden className="size-4" /></Link>
            ) : (
              <span aria-disabled className={cn(btn, "gap-1 text-muted-foreground/60")}>Next<ChevronRight aria-hidden className="size-4" /></span>
            )}
          </li>
        </ul>
      )}
    </nav>
  )
}

/** A search box for a list: a plain GET form that keeps the list's other filters. */
export function ListSearch({ path, params, value, label, placeholder }: { path: string; params: Record<string, string | null | undefined>; value: string; label: string; placeholder: string }) {
  return (
    <form method="get" action={path} role="search" className="flex w-full max-w-md items-center gap-2">
      {Object.entries(params).map(([k, v]) => (v && k !== "q" && k !== "page" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label htmlFor={`${path}-q`} className="sr-only">{label}</label>
      <input id={`${path}-q`} name="q" type="search" defaultValue={value} placeholder={placeholder} maxLength={80} className="min-h-11 w-full rounded-full border border-line bg-card px-4 focus-visible:outline-3 focus-visible:outline-ring" />
      <button type="submit" className="inline-flex min-h-11 items-center rounded-full bg-foreground px-5 font-bold text-white">Search</button>
    </form>
  )
}
