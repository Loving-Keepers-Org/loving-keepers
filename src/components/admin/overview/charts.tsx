import { cn } from "cn"

// Small, single-series charts for the overview. One teal series, so no legend; values appear on
// hover or keyboard focus, and a hidden table carries the same numbers for screen readers.

export type Bar = { key: string; short: string; long: string; value: number; shown: string }

export function BarChart({ bars, caption, unitNote, empty }: { bars: Bar[]; caption: string; unitNote?: string; empty: string }) {
  const max = Math.max(0, ...bars.map((b) => b.value))
  const every = bars.length > 12 ? Math.ceil(bars.length / 8) : 1
  return (
    <figure className="m-0">
      <div className="relative" aria-hidden>
        <div className="flex h-44 items-end gap-[2px] border-b border-line sm:gap-1.5">
          {bars.map((b) => (
            <div key={b.key} tabIndex={-1} className="group relative flex h-full flex-1 items-end">
              <div
                className={cn("w-full rounded-t-[4px] bg-accent/85 transition-colors group-hover:bg-accent", b.value === 0 && "bg-line")}
                style={{ height: max ? `${Math.max((b.value / max) * 100, b.value ? 2 : 0)}%` : "0%", minHeight: b.value ? 3 : 2 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-sm whitespace-nowrap text-white shadow-lg group-hover:block">
                <span className="block text-white/70">{b.long}</span>
                <span className="font-bold tabular-nums">{b.shown}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-[2px] sm:gap-1.5">
          {bars.map((b, i) => (
            <span key={b.key} className="flex-1 text-center text-xs text-muted-foreground">{i % every === 0 ? b.short : ""}</span>
          ))}
        </div>
        {max === 0 && <p className="absolute inset-x-0 top-14 text-center text-muted-foreground">{empty}</p>}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only">
        <caption>{caption}{unitNote ? `, ${unitNote}` : ""}</caption>
        <tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{b.long}</th><td>{b.shown}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

export function Spark({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values), min = Math.min(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${27 - ((v - min) / (max - min || 1)) * 24}`).join(" ")
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={cn("h-9 w-24 shrink-0 overflow-visible", className)}>
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
