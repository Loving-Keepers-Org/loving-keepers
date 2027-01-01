"use client"

import * as React from "react"
import { Popover } from "@base-ui/react/popover"
import { Select } from "@base-ui/react/select"
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock } from "lucide-react"
import { cn } from "cn"

// Our own dropdown, calendar and time list, styled like the rest of the site instead of the
// browser's. Each takes the id and aria props a <Field> hands it, so labels, hints and errors
// stay tied to it.

type FieldAria = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }

export const trigger =
  "lk-trigger flex min-h-12 w-full items-center gap-3 rounded-xl border border-input bg-surface px-4 text-left text-base text-foreground transition-colors hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive data-popup-open:border-foreground data-popup-open:ring-1 data-popup-open:ring-foreground"

/** A small rounded button, for "More dates" and "Other time" next to quick choices. */
const pillTrigger =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-mist px-4 text-base font-bold text-foreground transition-colors hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring data-popup-open:bg-line"

export const popup =
  "origin-(--transform-origin) rounded-2xl bg-surface p-1.5 text-foreground shadow-[0_16px_40px_rgb(31_38_41/0.16)] ring-1 ring-line outline-none transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0"

export type DropdownOption = { value: string; label: string; hint?: string }

/** A single-choice dropdown. */
export function Dropdown({
  value,
  onChange,
  options,
  placeholder = "Choose",
  icon,
  pill,
  compact,
  ...aria
}: FieldAria & {
  value: string
  onChange: (value: string) => void
  options: DropdownOption[]
  placeholder?: string
  icon?: React.ReactNode
  /** Tighter padding and a smaller arrow, for narrow boxes side by side. */
  compact?: boolean
  /** Show as a small button with this text instead of a full-width field. */
  pill?: string
}) {
  const items = options.map((o) => ({ value: o.value, label: o.label }))
  return (
    <Select.Root items={items} value={value || null} onValueChange={(v) => onChange((v as string | null) ?? "")} modal={false}>
      {pill ? (
        <Select.Trigger className={pillTrigger} {...aria}>
          {icon}
          {pill}
          <ChevronDown aria-hidden className="size-4 transition-transform duration-150 in-data-popup-open:rotate-180" />
        </Select.Trigger>
      ) : (
        <Select.Trigger className={cn(trigger, compact && "gap-1.5 px-3")} {...aria}>
          {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
          <Select.Value className="min-w-0 flex-1 truncate data-placeholder:text-muted-foreground" placeholder={placeholder} />
          <Select.Icon className="shrink-0 transition-transform duration-150 in-data-popup-open:rotate-180">
            <ChevronDown aria-hidden className={compact ? "size-4" : "size-5"} />
          </Select.Icon>
        </Select.Trigger>
      )}
      <Select.Portal>
        <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
          <Select.Popup className={cn(popup, "min-w-(--anchor-width)")}>
            <Select.List className="max-h-[min(22rem,var(--available-height))] scroll-py-1.5 overflow-y-auto overscroll-contain">
              {options.map((o) => (
                <Select.Item
                  key={o.value}
                  value={o.value}
                  className="flex min-h-11 cursor-default items-center gap-3 rounded-xl px-3 py-2 outline-none select-none data-highlighted:bg-mist data-selected:font-bold"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Select.ItemText>{o.label}</Select.ItemText>
                    {o.hint && <span className="text-sm font-normal text-muted-foreground">{o.hint}</span>}
                  </span>
                  <Select.ItemIndicator className="shrink-0 text-accent">
                    <Check aria-hidden className="size-5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

/** Start times every 30 minutes, from `from` to `to` (24-hour "HH:MM"), shown as "9:00 am". */
export function timeSlots(from = "06:00", to = "21:00", stepMinutes = 30): DropdownOption[] {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const out: DropdownOption[] = []
  for (let m = toMin(from); m <= toMin(to); m += stepMinutes) {
    const value = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
    out.push({ value, label: formatTime(value) })
  }
  return out
}

export function formatTime(hhmm: string) {
  const h = Number(hhmm.slice(0, 2))
  const m = hhmm.slice(3, 5)
  if (h === 12 && m === "00") return "12:00 noon"
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`
}

/** A start time picked from a list. */
export function TimePicker(props: FieldAria & { value: string; onChange: (value: string) => void; from?: string; to?: string; pill?: string }) {
  const { from, to, ...rest } = props
  const options = timeSlots(from, to)
  // Keep an older or unusual saved time visible rather than blank.
  if (rest.value && !options.some((o) => o.value === rest.value)) options.push({ value: rest.value, label: formatTime(rest.value) })
  return <Dropdown {...rest} options={options} placeholder="Choose a time" icon={<Clock aria-hidden className="size-5" />} />
}

// ---- Calendar ------------------------------------------------------------------------------

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
const WEEK_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

function parse(iso: string) {
  return new Date(`${iso}T12:00:00Z`)
}
function iso(d: Date) {
  return d.toISOString().slice(0, 10)
}
function addDays(isoDate: string, n: number) {
  const d = parse(isoDate)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
function monthStart(isoDate: string) {
  return `${isoDate.slice(0, 7)}-01`
}
function addMonths(isoMonth: string, n: number) {
  const d = parse(isoMonth)
  d.setUTCMonth(d.getUTCMonth() + n, 1)
  return iso(d)
}
const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
const longLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
const shortLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/** A date chosen from a calendar that opens under the field. Dates are "YYYY-MM-DD". */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  placeholder = "Choose a date",
  pill,
  ...aria
}: FieldAria & {
  value: string
  onChange: (value: string) => void
  min: string
  max: string
  placeholder?: string
  /** Show as a small button with this text instead of a full-width field. */
  pill?: string
}) {
  const [open, setOpen] = React.useState(false)
  const start = value || min
  const [month, setMonth] = React.useState(monthStart(start))
  const [focus, setFocus] = React.useState(start)
  const grid = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return
    const id = requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus())
    return () => cancelAnimationFrame(id)
  }, [open, focus])

  function onOpenChange(next: boolean) {
    if (next) {
      const s = value || min
      setMonth(monthStart(s))
      setFocus(s)
    }
    setOpen(next)
  }

  function moveTo(d: string) {
    const clamped = d < min ? min : d > max ? max : d
    setFocus(clamped)
    setMonth(monthStart(clamped))
  }

  function onKey(e: React.KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key in steps) {
      e.preventDefault()
      moveTo(addDays(focus, steps[e.key]))
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault()
      const d = parse(focus)
      d.setUTCMonth(d.getUTCMonth() + (e.key === "PageUp" ? -1 : 1))
      moveTo(iso(d))
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault()
      const dow = (parse(focus).getUTCDay() + 6) % 7
      moveTo(addDays(focus, e.key === "Home" ? -dow : 6 - dow))
    }
  }

  // Six rows of seven, starting on the Monday on or before the 1st.
  const lead = (parse(month).getUTCDay() + 6) % 7
  const first = addDays(month, -lead)
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const rows = Array.from({ length: 6 }, (_, r) => days.slice(r * 7, r * 7 + 7)).filter((row) => row.some((d) => d.slice(0, 7) === month.slice(0, 7)))
  const canBack = monthStart(min) < month
  const canNext = addMonths(month, 1) <= max

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      {pill ? (
        <Popover.Trigger className={pillTrigger} {...aria}>
          <CalendarDays aria-hidden className="size-5" />
          {pill}
        </Popover.Trigger>
      ) : (
        <Popover.Trigger className={trigger} {...aria}>
          <CalendarDays aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <span className={cn("min-w-0 flex-1 truncate", !value && "text-muted-foreground")}>{value ? shortLabel.format(parse(value)) : placeholder}</span>
          <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform duration-150 in-data-popup-open:rotate-180" />
        </Popover.Trigger>
      )}
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" className="z-50">
          <Popover.Popup className={cn(popup, "w-[min(21rem,calc(100vw-2.5rem))] p-4")} initialFocus={false}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMonth(addMonths(month, -1))}
                disabled={!canBack}
                aria-label="Previous month"
                className="flex size-10 items-center justify-center rounded-full hover:bg-mist disabled:opacity-30"
              >
                <ChevronLeft aria-hidden className="size-5" />
              </button>
              <p aria-live="polite" className="font-heading text-lg font-extrabold">
                {monthLabel.format(parse(month))}
              </p>
              <button
                type="button"
                onClick={() => setMonth(addMonths(month, 1))}
                disabled={!canNext}
                aria-label="Next month"
                className="flex size-10 items-center justify-center rounded-full hover:bg-mist disabled:opacity-30"
              >
                <ChevronRight aria-hidden className="size-5" />
              </button>
            </div>

            <div ref={grid} role="grid" aria-label={monthLabel.format(parse(month))} onKeyDown={onKey} className="mt-3">
              <div role="row" className="grid grid-cols-7">
                {WEEK.map((d, i) => (
                  <span key={d} role="columnheader" aria-label={WEEK_LONG[i]} className="flex h-8 items-center justify-center text-sm font-bold text-muted-foreground">
                    {d}
                  </span>
                ))}
              </div>
              {rows.map((row) => (
                <div role="row" key={row[0]} className="grid grid-cols-7 gap-y-1">
                  {row.map((d) => {
                    const inMonth = d.slice(0, 7) === month.slice(0, 7)
                    const disabled = d < min || d > max
                    const selected = d === value
                    if (!inMonth) return <span key={d} role="gridcell" />
                    return (
                      <span key={d} role="gridcell" aria-selected={selected} className="flex justify-center">
                        <button
                          type="button"
                          data-date={d}
                          tabIndex={d === focus ? 0 : -1}
                          disabled={disabled}
                          aria-label={longLabel.format(parse(d))}
                          aria-pressed={selected}
                          onClick={() => {
                            onChange(d)
                            setOpen(false)
                          }}
                          onFocus={() => setFocus(d)}
                          className={cn(
                            "flex size-10 items-center justify-center rounded-full text-base tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring",
                            selected ? "bg-foreground font-bold text-white" : "hover:bg-mist",
                            d === min && !selected && "ring-1 ring-line",
                            disabled && "cursor-default text-muted-foreground/40 hover:bg-transparent",
                          )}
                        >
                          {Number(d.slice(8))}
                        </button>
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted-foreground">Earliest: {longLabel.format(parse(min))}</p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

// ---- Date of birth and plain-form dates ----------------------------------------------------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

/** A date of birth as day, month and year lists: quicker than paging a calendar back decades. Emits "YYYY-MM-DD", or "" until all three are chosen. */
/** Day, month and year boxes side by side, each with its label inside, for a date of birth. */
export function DateOfBirthPicker({
  id,
  value,
  onChange,
  hint = "Your date of birth, as it appears on your ID.",
  error,
  minAge = 18,
  maxAge = 80,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
  minAge?: number
  maxAge?: number
}) {
  const [parts, setParts] = React.useState(() => {
    const [y = "", m = "", d = ""] = value ? value.split("-") : []
    return { y, m, d }
  })
  const thisYear = new Date().getUTCFullYear()
  const years = Array.from({ length: maxAge - minAge + 1 }, (_, i) => String(thisYear - minAge - i))
  const daysIn = parts.y && parts.m ? new Date(Date.UTC(Number(parts.y), Number(parts.m), 0)).getUTCDate() : 31
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined

  function set(key: "y" | "m" | "d", v: string) {
    const next = { ...parts, [key]: v }
    const max = next.y && next.m ? new Date(Date.UTC(Number(next.y), Number(next.m), 0)).getUTCDate() : 31
    if (next.d && Number(next.d) > max) next.d = ""
    setParts(next)
    onChange(next.y && next.m && next.d ? `${next.y}-${next.m}-${next.d}` : "")
  }

  const boxes = [
    { key: "d" as const, boxId: id, label: "Day", options: Array.from({ length: daysIn }, (_, i) => ({ value: String(i + 1).padStart(2, "0"), label: String(i + 1) })) },
    { key: "m" as const, boxId: `${id}-month`, label: "Month", options: MONTHS.map((m, i) => ({ value: String(i + 1).padStart(2, "0"), label: m })) },
    { key: "y" as const, boxId: `${id}-year`, label: "Year", options: years.map((y) => ({ value: y, label: y })) },
  ]

  return (
    <fieldset aria-describedby={describedBy} className="flex min-w-0 flex-col gap-1.5">
      <legend className="sr-only">Date of birth</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)] gap-2 sm:max-w-md">
        {boxes.map((b) => (
          <div key={b.key} className="float-field lk-compact" data-float="auto" data-empty={parts[b.key] ? undefined : ""}>
            <Dropdown compact id={b.boxId} aria-describedby={describedBy} aria-invalid={error ? true : undefined} value={parts[b.key]} onChange={(v) => set(b.key, v)} placeholder="" options={b.options} />
            <label htmlFor={b.boxId} className="float-label">
              {b.label}
            </label>
          </div>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="text-base text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-base font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** A calendar for a plain GET form: keeps its value in a hidden input under `name`. */
export function DateFilter({ name, defaultValue, min, max, placeholder = "Any date", ...aria }: FieldAria & { name: string; defaultValue?: string; min: string; max: string; placeholder?: string }) {
  const [value, setValue] = React.useState(defaultValue ?? "")
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <DatePicker {...aria} value={value} onChange={setValue} min={min} max={max} placeholder={placeholder} />
    </>
  )
}
