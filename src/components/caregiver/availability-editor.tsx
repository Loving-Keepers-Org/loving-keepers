"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { FormMessage } from "@/components/ui/field"
import { saveAvailability } from "@/app/caregiver/actions"
import { availabilitySchema, MAX_SLOTS_PER_DAY } from "@/lib/validation/caregiver"

type Slot = { weekday: number; start: string; end: string }

// Monday first, as people plan their week; stored as 0 = Sunday.
const DAYS = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [0, "Sunday"],
] as const

const TIMES = Array.from({ length: 49 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, "0")
  return `${h}:${i % 2 ? "30" : "00"}`
})

function label(t: string) {
  if (t === "24:00") return "Midnight (end)"
  if (t === "00:00") return "Midnight"
  const [h, m] = t.split(":").map(Number)
  if (h === 12 && m === 0) return "Noon"
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`
}

const SHORT: Record<number, string> = { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 0: "Sun" }

function minutes(t: string) {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + m
}

export function AvailabilityEditor({ initial, next }: { initial: Slot[]; next?: string }) {
  const router = useRouter()
  const [slots, setSlots] = useState<Slot[]>(initial)
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null)

  const change = (f: (s: Slot[]) => Slot[]) => {
    setMessage(null)
    setSlots(f)
  }
  const update = (i: number, patch: Partial<Slot>) => change((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const remove = (i: number) => change((s) => s.filter((_, j) => j !== i))
  const add = (weekday: number) => change((s) => [...s, { weekday, start: "08:00", end: "17:00" }])
  const toggle = (weekday: number, on: boolean) => change((s) => (on ? [...s, { weekday, start: "08:00", end: "17:00" }] : s.filter((x) => x.weekday !== weekday)))
  const preset = (days: number[]) => change(() => days.map((weekday) => ({ weekday, start: "08:00", end: "17:00" })))
  const copyMonday = () =>
    change((s) => {
      const mon = s.filter((x) => x.weekday === 1)
      return [...s.filter((x) => x.weekday === 0 || x.weekday === 1 || x.weekday === 6), ...[2, 3, 4, 5].flatMap((weekday) => mon.map((m) => ({ ...m, weekday })))]
    })

  const hours = slots.reduce((t, x) => t + Math.max(0, minutes(x.end) - minutes(x.start)) / 60, 0)
  const daysOn = new Set(slots.map((x) => x.weekday))

  function save() {
    setMessage(null)
    const checked = availabilitySchema.safeParse({ slots })
    if (!checked.success) return setMessage({ tone: "error", text: checked.error.issues[0].message })
    if (!slots.length) return setMessage({ tone: "error", text: "Add at least one time you can work" })
    start(async () => {
      const res = await saveAvailability({ slots })
      if (!res.ok) return setMessage({ tone: "error", text: res.message ?? "We could not save your times." })
      if (next) router.push(next)
      else {
        setMessage({ tone: "info", text: "Your working times are saved." })
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl bg-mist p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-bold">{daysOn.size ? `${Number(hours.toFixed(1))} hours a week, ${daysOn.size} ${daysOn.size === 1 ? "day" : "days"}` : "No working times yet"}</p>
          <p className="text-base text-muted-foreground">West Africa Time (WAT)</p>
        </div>
        <ul aria-label="Days you work" className="mt-3 grid grid-cols-7 gap-1.5">
          {DAYS.map(([weekday, name]) => (
            <li key={weekday} className={cn("flex flex-col items-center rounded-lg py-2 text-sm font-bold", daysOn.has(weekday) ? "bg-accent text-white" : "bg-surface text-muted-foreground")}>
              <span aria-hidden>{SHORT[weekday]}</span>
              <span className="sr-only">
                {name}: {daysOn.has(weekday) ? "working" : "off"}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="self-center text-base text-muted-foreground">Quick start:</span>
          <button type="button" onClick={() => preset([1, 2, 3, 4, 5])} className="min-h-11 rounded-full bg-surface px-3.5 text-base font-bold ring-1 ring-line hover:bg-line">
            Weekdays, 8 to 5
          </button>
          <button type="button" onClick={() => preset([1, 2, 3, 4, 5, 6, 0])} className="min-h-11 rounded-full bg-surface px-3.5 text-base font-bold ring-1 ring-line hover:bg-line">
            Every day, 8 to 5
          </button>
          {daysOn.has(1) && (
            <button type="button" onClick={copyMonday} className="min-h-11 rounded-full bg-surface px-3.5 text-base font-bold ring-1 ring-line hover:bg-line">
              Copy Monday to weekdays
            </button>
          )}
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-line rounded-2xl ring-1 ring-line">
        {DAYS.map(([weekday, name]) => {
          const daySlots = slots.map((s, i) => ({ ...s, i })).filter((s) => s.weekday === weekday)
          const on = daySlots.length > 0
          return (
            <li key={weekday} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:p-4">
              <div className="flex items-center justify-between gap-3 sm:w-44 sm:shrink-0 sm:pt-2.5">
                <span id={`day-${weekday}`} className="font-bold">
                  {name}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-labelledby={`day-${weekday}`}
                  onClick={() => toggle(weekday, !on)}
                  className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "bg-accent" : "bg-line")}
                >
                  <span aria-hidden className={cn("absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
                </button>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {!on && <p className="text-muted-foreground sm:pt-2.5">Day off</p>}
                {daySlots.map((s) => (
                  <div key={s.i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_2.75rem]">
                    <Select aria-label={`${name} from`} value={s.start} onChange={(e) => update(s.i, { start: e.target.value })}>
                      {TIMES.slice(0, -1).map((t) => (
                        <option key={t} value={t}>
                          {label(t)}
                        </option>
                      ))}
                    </Select>
                    <span aria-hidden className="hidden text-muted-foreground sm:inline">
                      to
                    </span>
                    <Select aria-label={`${name} until`} value={s.end} onChange={(e) => update(s.i, { end: e.target.value })}>
                      {TIMES.slice(1).map((t) => (
                        <option key={t} value={t}>
                          {label(t)}
                        </option>
                      ))}
                    </Select>
                    <Button type="button" variant="ghost" className="px-0" aria-label={`Remove this ${name} time`} onClick={() => remove(s.i)}>
                      <X aria-hidden />
                    </Button>
                  </div>
                ))}
                {on && daySlots.length < MAX_SLOTS_PER_DAY && (
                  <button type="button" onClick={() => add(weekday)} className="inline-flex min-h-11 items-center gap-1.5 self-start font-bold text-accent hover:underline">
                    <Plus aria-hidden className="size-4" />
                    Add another time
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="text-base text-muted-foreground">For an overnight shift, end one day at midnight and start the next day at midnight.</p>

      <div className="sticky bottom-[calc(var(--tabbar,0px)+0.75rem)] z-10 flex flex-col gap-3 rounded-2xl bg-surface/95 p-3 shadow-[0_8px_30px_rgb(31_38_41/0.14)] ring-1 ring-line backdrop-blur">
        {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
        <Button type="button" size="full" loading={pending} onClick={save}>
          {next ? "Save and continue" : "Save working times"}
        </Button>
      </div>
    </div>
  )
}
