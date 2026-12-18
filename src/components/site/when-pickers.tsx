"use client"

import { useEffect, useRef } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"
import { DatePicker, TimePicker, formatTime } from "@/components/ui/pickers"

// Quick, one-tap choices for the booking flow's "When": the next two weeks as a strip of dates,
// and start times as pills grouped by part of the day. The full calendar and the half-hour list
// stay one tap away for anything else.

function parse(iso: string) {
  return new Date(`${iso}T12:00:00Z`)
}
function addDays(iso: string, n: number) {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dow = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" })
const mon = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" })
const full = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
const short = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })

const chip =
  "relative flex cursor-pointer select-none items-center justify-center rounded-2xl ring-1 transition-[background-color,box-shadow,color] duration-150 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
const on = "bg-foreground text-white ring-foreground"
const off = "bg-surface ring-line hover:ring-foreground"

function ErrorText({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <p id={id} className="mt-2 text-base font-bold text-destructive">
      {children}
    </p>
  )
}

/** The next `count` bookable days as chips, then "More dates" for the full calendar. */
export function DateStrip({
  id,
  label,
  value,
  onChange,
  min,
  max,
  count = 14,
  error,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  min: string
  max: string
  count?: number
  error?: string
}) {
  const days = Array.from({ length: count }, (_, i) => addDays(min, i)).filter((d) => d <= max)
  const scroller = useRef<HTMLDivElement>(null)
  const outside = value && !days.includes(value)

  // Keep the chosen day in view, e.g. when coming back to this step.
  useEffect(() => {
    scroller.current?.querySelector<HTMLElement>(`[data-date="${value}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [value])

  function nudge(dir: number) {
    const el = scroller.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" })
  }

  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="min-w-0">
      <legend id={id} tabIndex={-1} className="font-bold outline-none">
        {label}
      </legend>

      <div
        ref={scroller}
        className="relative -mx-5 mt-3 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pt-1 pb-2 [mask-image:linear-gradient(to_right,transparent,black_1.25rem,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] sm:-mx-7 sm:scroll-px-7 sm:px-7 [&::-webkit-scrollbar]:hidden"
      >
        {days.map((d, i) => {
          const checked = d === value
          const firstOfMonth = d.endsWith("-01")
          return (
            <label key={d} data-date={d} className={cn(chip, "h-20 w-16 shrink-0 snap-start flex-col gap-0.5", checked ? on : off)}>
              <input type="radio" name={`${id}-strip`} checked={checked} onChange={() => onChange(d)} className="sr-only" aria-label={full.format(parse(d))} />
              <span className={cn("text-sm font-bold", checked ? "text-white/80" : "text-muted-foreground")}>{dow.format(parse(d))}</span>
              <span className="text-xl font-bold tabular-nums leading-none">{Number(d.slice(8))}</span>
              <span className={cn("text-xs font-bold", checked ? "text-white/80" : "text-muted-foreground", !(i === 0 || firstOfMonth) && "invisible")}>
                {mon.format(parse(d))}
              </span>
            </label>
          )
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <DatePicker id={`${id}-more`} value={value} onChange={onChange} min={min} max={max} pill={outside ? short.format(parse(value)) : "More dates"} />
        {outside && <span className="text-base text-muted-foreground">Chosen from the calendar</span>}
      <div className="ml-auto flex gap-1 max-sm:hidden">
          <button type="button" onClick={() => nudge(-1)} aria-label="Earlier dates" className="flex size-9 items-center justify-center rounded-full ring-1 ring-line hover:ring-foreground">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => nudge(1)} aria-label="Later dates" className="flex size-9 items-center justify-center rounded-full ring-1 ring-line hover:ring-foreground">
            <ChevronRight aria-hidden className="size-4" />
          </button>
      </div>
      </div>
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </fieldset>
  )
}

const PARTS: { label: string; hours: number[] }[] = [
  { label: "Morning", hours: [6, 7, 8, 9, 10, 11] },
  { label: "Afternoon", hours: [12, 13, 14, 15, 16] },
  { label: "Evening", hours: [17, 18, 19, 20, 21] },
]
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`

/** Start times on the hour as pills by part of the day; "Other time" for the half hours. */
export function TimePills({ id, label, hint, value, onChange, error }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; error?: string }) {
  const onHour = PARTS.some((p) => p.hours.some((h) => hh(h) === value))
  return (
    <fieldset aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}>
      <legend id={id} tabIndex={-1} className="font-bold outline-none">
        {label}
      </legend>
      {hint && (
        <p id={`${id}-hint`} className="text-base text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="mt-3 flex flex-col gap-3">
        {PARTS.map((part) => (
          <div key={part.label} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p className="w-22 shrink-0 text-sm font-bold text-muted-foreground">{part.label}</p>
            <div className="flex flex-wrap gap-2">
              {part.hours.map((h) => {
                const t = hh(h)
                const checked = t === value
                return (
                  <label key={t} className={cn(chip, "h-11 min-w-16 px-3 text-base font-bold tabular-nums", checked ? on : off)}>
                    <input type="radio" name={`${id}-pills`} checked={checked} onChange={() => onChange(t)} className="sr-only" aria-label={formatTime(t)} />
                    {h === 12 ? "12 noon" : `${h % 12} ${h < 12 ? "am" : "pm"}`}
                  </label>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <TimePicker id={`${id}-other`} value={value} onChange={onChange} pill={!onHour && value ? formatTime(value) : "Other time"} />
        {!onHour && value && <span className="text-base text-muted-foreground">Chosen from the list</span>}
      </div>
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </fieldset>
  )
}

/** "9:00 am to 5:00 pm", or "… to 7:00 am the next day" when it runs past midnight. */
export function timeRange(start: string, hours: number) {
  const startMin = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5))
  const end = startMin + hours * 60
  const t = end % (24 * 60)
  const endText = formatTime(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`)
  return `${formatTime(start)} to ${endText}${end >= 24 * 60 ? " the next day" : ""}`
}
