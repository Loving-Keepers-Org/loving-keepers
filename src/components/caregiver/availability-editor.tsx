"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus, X } from "lucide-react"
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
  if (t === "24:00") return "Midnight (end of day)"
  if (t === "00:00") return "Midnight"
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`
}

export function AvailabilityEditor({ initial, next }: { initial: Slot[]; next?: string }) {
  const router = useRouter()
  const [slots, setSlots] = useState<Slot[]>(initial)
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null)

  const update = (i: number, patch: Partial<Slot>) => setSlots((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const remove = (i: number) => setSlots((s) => s.filter((_, j) => j !== i))
  const add = (weekday: number) => setSlots((s) => [...s, { weekday, start: "08:00", end: "17:00" }])

  function save() {
    setMessage(null)
    const checked = availabilitySchema.safeParse({ slots })
    if (!checked.success) return setMessage({ tone: "error", text: checked.error.issues[0].message })
    if (!slots.length) return setMessage({ tone: "error", text: "Add at least one time you can work" })
    start(async () => {
      const res = await saveAvailability({ slots })
      if (!res.ok) return setMessage({ tone: "error", text: res.message ?? "We could not save your times." })
      if (next) router.push(next)
      else setMessage({ tone: "info", text: "Your working times are saved." })
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground">
        All times are in West Africa Time (WAT). For an overnight shift, end one day at midnight and start the next day at midnight.
      </p>
      <ul className="flex flex-col gap-5">
        {DAYS.map(([weekday, name]) => {
          const daySlots = slots.map((s, i) => ({ ...s, i })).filter((s) => s.weekday === weekday)
          return (
            <li key={weekday} className="flex flex-col gap-2">
              <p className="font-bold">{name}</p>
              {daySlots.length === 0 && <p className="text-base text-muted-foreground">Not available</p>}
              {daySlots.map((s) => (
                <div key={s.i} className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-base">From</span>
                    <Select value={s.start} onChange={(e) => update(s.i, { start: e.target.value })}>
                      {TIMES.slice(0, -1).map((t) => (
                        <option key={t} value={t}>
                          {label(t)}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-base">Until</span>
                    <Select value={s.end} onChange={(e) => update(s.i, { end: e.target.value })}>
                      {TIMES.slice(1).map((t) => (
                        <option key={t} value={t}>
                          {label(t)}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <Button type="button" variant="ghost" aria-label={`Remove this ${name} time`} onClick={() => remove(s.i)}>
                    <X aria-hidden />
                  </Button>
                </div>
              ))}
              {daySlots.length < MAX_SLOTS_PER_DAY && (
                <Button type="button" variant="link" className="self-start" onClick={() => add(weekday)}>
                  <Plus aria-hidden />
                  {daySlots.length ? `Add another ${name} time` : `Add ${name}`}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="button" size="full" loading={pending} onClick={save}>
        {next ? "Save and continue" : "Save working times"}
      </Button>
    </div>
  )
}
