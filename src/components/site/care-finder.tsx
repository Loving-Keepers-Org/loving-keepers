"use client"

import { useRef, useState } from "react"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { cn } from "cn"

export type FinderService = {
  code: string
  name: string
  hourly: string // formatted on the server, e.g. "₦2,000"
  hours: number
  total: string // service amount for the minimum hours plus the local fee
}

export type FinderTab = {
  key: string
  label: string
  intro: string
  services: FinderService[]
  photo: StaticImageData
  photoAlt: string
}

/**
 * "Who needs care?": tabs by who the care is for, each showing the matching services with live
 * prices. Follows the ARIA tabs pattern: arrow keys, Home and End move between tabs.
 */
export function CareFinder({
  tabs,
  feeNote,
  bookHref,
}: {
  tabs: FinderTab[]
  feeNote: string
  bookHref: string
}) {
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const last = tabs.length - 1
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (i === last ? 0 : i + 1)
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (i === 0 ? last : i - 1)
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null
    if (next === null) return
    e.preventDefault()
    setActive(next)
    refs.current[next]?.focus()
  }

  const tab = tabs[active]
  return (
    <div>
      <h2 id="care-finder-title" className="text-3xl sm:text-4xl lg:text-5xl">
        Who needs care?
      </h2>
      <div role="tablist" aria-labelledby="care-finder-title" className="mt-8 grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        {tabs.map((t, i) => (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`finder-tab-${t.key}`}
            aria-selected={i === active}
            aria-controls={`finder-panel-${t.key}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "min-h-11 rounded-md border px-4 py-2 text-base font-bold transition-colors duration-150 active:translate-y-px",
              i === active
                ? "border-foreground bg-foreground text-white"
                : "border-input bg-surface text-foreground hover:bg-mist",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`finder-panel-${tab.key}`}
        aria-labelledby={`finder-tab-${tab.key}`}
        tabIndex={0}
        className="mt-6 grid gap-6 rounded-[20px] bg-surface p-4 focus-visible:outline-offset-4 sm:p-6 lg:grid-cols-[1fr_1.1fr] lg:gap-10"
      >
        <Image
          key={tab.key}
          src={tab.photo}
          alt={tab.photoAlt}
          placeholder="blur"
          sizes="(min-width: 1024px) 520px, 100vw"
          className="aspect-[4/3] w-full rounded-xl object-cover motion-safe:animate-[fade-in_250ms_ease-out]"
        />
        <div className="flex flex-col">
        <p className="text-lg">{tab.intro}</p>
        <ul className="mt-4 flex flex-col gap-3">
          {tab.services.map((s) => (
            <li key={s.code} className="rounded-md bg-bg px-4 py-3">
              <p className="flex flex-col">
                <span className="font-bold">{s.name}</span>
                <span className="tabular-nums">
                  <span className="font-bold">{s.hourly}</span> an hour
                </span>
              </p>
              <p className="mt-0.5 text-base text-muted-foreground">
                {s.hours} hours: <span className="tabular-nums">{s.total}</span> in total
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-base text-muted-foreground">{feeNote}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href={bookHref}
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
          >
            Book care
          </Link>
          <Link href="/#services" className="inline-flex min-h-11 items-center underline underline-offset-4">
            See every price
          </Link>
        </div>
        </div>
      </div>
    </div>
  )
}
