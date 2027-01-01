import Link from "next/link"
import { cn } from "cn"

// Shared pieces for admin lists: status tabs, badges, and rows that read as a table on wide screens
// and as cards on phones.

/** `className` can change the edge-to-edge margins, to match a page with different padding. */
export function StatusTabs({ label, tabs, className }: { label: string; tabs: { href: string; label: string; count: number; current: boolean; alert?: boolean }[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn("-mx-5 overflow-x-auto px-5 lg:mx-0 lg:px-0", className)}>
      <ul className="flex w-max gap-1 rounded-xl bg-mist p-1 lg:w-auto lg:flex-wrap">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg px-3.5 whitespace-nowrap",
                t.current ? "bg-surface font-bold text-foreground shadow-sm ring-1 ring-line" : "text-muted-foreground hover:bg-surface/60 hover:text-foreground",
              )}
            >
              {t.label}
              <span
                className={cn(
                  "min-w-6 rounded-full px-1.5 text-center text-sm font-bold tabular-nums",
                  t.alert && t.count > 0 ? "bg-destructive text-white" : t.current ? "bg-tint-sky text-foreground" : "bg-line/70 text-foreground",
                )}
              >
                {t.count}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

const TONE = {
  urgent: "bg-destructive text-white",
  warn: "bg-tint-marigold text-foreground",
  info: "bg-tint-sky text-foreground",
  quiet: "bg-mist text-muted-foreground",
  ok: "bg-tint-lilac text-foreground",
} as const

export function Badge({ tone = "quiet", children }: { tone?: keyof typeof TONE; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap", TONE[tone])}>{children}</span>
}

/** Column headings over a RowList, shown on wide screens only. `cols` must match the rows' grid. */
export function RowHead({ cols, children }: { cols: string; children: React.ReactNode }) {
  return (
    <div aria-hidden className={cn("hidden gap-4 px-5 pb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase lg:grid", cols)}>
      {children}
    </div>
  )
}

export function RowList({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl bg-card ring-1 ring-border">{children}</ul>
}

export function Row({ href, cols, children }: { href: string; cols: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className={cn("flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-4 hover:bg-mist [&>:first-child]:w-full lg:[&>:first-child]:w-auto focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring lg:grid lg:items-center lg:gap-4", cols)}>
        {children}
      </Link>
    </li>
  )
}

/** Day headings for a list sorted by date: "Today", "Tomorrow", then the date. */
export function dayLabel(iso: string) {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d)
  const key = day(new Date(iso))
  const today = day(new Date())
  const tomorrow = day(new Date(Date.now() + 86_400_000))
  const yesterday = day(new Date(Date.now() - 86_400_000))
  if (key === today) return "Today"
  if (key === tomorrow) return "Tomorrow"
  if (key === yesterday) return "Yesterday"
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso))
}

export function lagosTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso))
}

/** Groups rows by their Lagos day, keeping order. */
export function byDay<T>(rows: T[], at: (r: T) => string) {
  const out: { label: string; rows: T[] }[] = []
  for (const r of rows) {
    const label = dayLabel(at(r))
    const last = out[out.length - 1]
    if (last?.label === label) last.rows.push(r)
    else out.push({ label, rows: [r] })
  }
  return out
}
