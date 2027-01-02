"use client"

import { useEffect, useState } from "react"
import { cn } from "cn"

const full = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" })
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })

const clock = (d: Date) => timeFmt.format(d).replace(" ", "\u202f")

/**
 * The date and the time in Lagos, ticking. Rendered after mount so the server and the browser never
 * disagree about the minute.
 */
export function LagosClock({ className, dateClassName, timeClassName, stacked = false }: { className?: string; dateClassName?: string; timeClassName?: string; stacked?: boolean }) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    let id: ReturnType<typeof setInterval> | undefined
    const first = setTimeout(() => {
      setNow(new Date())
      id = setInterval(() => setNow(new Date()), 60_000)
    }, 60_000 - (Date.now() % 60_000))
    return () => {
      clearTimeout(first)
      if (id) clearInterval(id)
    }
  }, [])
  if (!now) return <span className={className} aria-hidden />
  return (
    <time dateTime={now.toISOString()} className={className}>
      {stacked ? <span className={cn("block", timeClassName)}>{clock(now)}</span> : null}
      <span className={cn(stacked && "block", dateClassName)}>
        {full.format(now)}
        {stacked ? "" : " · "}
      </span>
      {stacked ? null : <span className={cn("tabular-nums", timeClassName)}>{clock(now)}</span>}
    </time>
  )
}
