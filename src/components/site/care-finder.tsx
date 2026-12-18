"use client"

import { useRef, useState } from "react"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { ArrowRight, Baby, ChevronRight, HeartHandshake } from "lucide-react"
import { cn } from "cn"
import { ChildIcon, OlderParentIcon } from "@/components/brand/care-icons"

export type FinderService = {
  code: string
  name: string
  hourly: string // formatted on the server, e.g. "₦2,000"
}

export type FinderTab = {
  key: string
  label: string
  intro: string
  photo: StaticImageData
  photoAlt: string
  /** The preview card's colour for this audience. */
  tint: "marigold" | "lilac" | "sky" | "coral"
  icon: "older" | "child" | "mother" | "extra"
  /** Lowest hourly rate among this audience's services, formatted. */
  from: string
  services: FinderService[]
  /** An illustrative week, priced by the hour including the fee; null if its service is off. */
  week: { service: string; days: string[]; hours: number; total: string } | null
}

const TINT: Record<FinderTab["tint"], string> = {
  marigold: "bg-tint-marigold",
  lilac: "bg-tint-lilac",
  sky: "bg-tint-sky",
  coral: "bg-tint-coral",
}

const ICON: Record<FinderTab["icon"], React.ComponentType<{ className?: string }>> = {
  older: OlderParentIcon,
  child: ChildIcon,
  mother: Baby,
  extra: HeartHandshake,
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

/**
 * "Who needs care?". Every audience is visible at once: large rows on big screens, photo cards to
 * swipe through on phones. Choosing one shows its services and an example week with its price.
 * One ARIA tablist serves both layouts (arrow keys, Home and End move between audiences).
 */
export function CareFinder({
  id,
  tabs,
  feeNote,
  bookHref,
}: {
  id?: string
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
    choose(next)
    refs.current[next]?.focus()
  }

  function choose(i: number) {
    setActive(i)
    refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })
  }

  const tab = tabs[active]
  return (
    <section id={id} className="bg-bg">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
          <div className="min-w-0">
            <h2 id="care-finder-title" className="text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
              Who needs care?
            </h2>
            <p className="mt-4 max-w-[38ch] text-lg">Choose who the care is for to see what we offer and what a week can cost.</p>

            <div
              role="tablist"
              aria-labelledby="care-finder-title"
              className="-mx-5 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-2 [scrollbar-width:none] lg:mx-0 lg:snap-none lg:flex-col lg:gap-2 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((t, i) => {
                const Icon = ICON[t.icon]
                const selected = i === active
                return (
                  <button
                    key={t.key}
                    ref={(el) => {
                      refs.current[i] = el
                    }}
                    type="button"
                    role="tab"
                    id={`finder-tab-${t.key}`}
                    aria-selected={selected}
                    aria-controls="finder-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => choose(i)}
                    onKeyDown={(e) => onKeyDown(e, i)}
                    className={cn(
                      "group relative shrink-0 snap-start text-left transition-[background-color,box-shadow,transform] duration-200 motion-reduce:transition-none",
                      // Phones: a tall photo card.
                      "w-[70%] overflow-hidden rounded-[1.5rem] sm:w-[45%]",
                      selected ? "max-lg:ring-4 max-lg:ring-foreground" : "max-lg:opacity-90",
                      // Large screens: a row.
                      "lg:flex lg:w-full lg:items-center lg:gap-4 lg:rounded-2xl lg:p-4 lg:opacity-100",
                      selected ? "lg:bg-surface lg:shadow-[0_8px_30px_rgb(31_38_41/0.10)] lg:ring-1 lg:ring-line" : "lg:hover:bg-surface/60",
                    )}
                  >
                    {/* Phones */}
                    <span className="relative block aspect-[4/5] lg:hidden">
                      <Image src={t.photo} alt="" placeholder="blur" fill sizes="(min-width: 640px) 45vw, 70vw" className="object-cover" />
                      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
                      <span className="absolute inset-x-0 bottom-0 flex flex-col p-4 text-white">
                        <span className="text-xl font-bold leading-tight">{t.label}</span>
                        <span className="text-base">From {t.from} an hour</span>
                      </span>
                    </span>
                    {/* Large screens */}
                    <span
                      className={cn(
                        "flex size-14 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 max-lg:hidden",
                        selected ? TINT[t.tint] : "bg-mist",
                      )}
                    >
                      <Icon aria-hidden className="size-7" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col max-lg:hidden">
                      <span className="text-xl font-bold leading-tight">{t.label}</span>
                      <span className="text-base text-muted-foreground">From {t.from} an hour</span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className={cn(
                        "size-6 shrink-0 transition-transform duration-200 max-lg:hidden motion-reduce:transition-none",
                        selected ? "translate-x-0.5" : "opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100",
                      )}
                    />
                  </button>
                )
              })}
            </div>
          </div>

          <div
            role="tabpanel"
            id="finder-panel"
            aria-labelledby={`finder-tab-${tab.key}`}
            tabIndex={0}
            className={cn(
              "min-w-0 overflow-hidden rounded-[2rem] transition-colors duration-500 ease-out focus-visible:outline-offset-4 motion-reduce:transition-none",
              TINT[tab.tint],
            )}
          >
            <div className="relative aspect-[16/9] max-lg:hidden">
              <Image
                key={tab.key}
                src={tab.photo}
                alt={tab.photoAlt}
                placeholder="blur"
                fill
                sizes="(min-width: 1152px) 680px, 60vw"
                className="object-cover object-[50%_35%] motion-safe:animate-[fade-in_300ms_ease-out]"
              />
            </div>

            <div key={tab.key} className="p-5 motion-safe:animate-[fade-in_300ms_ease-out] sm:p-8">
              <h3 className="text-2xl sm:text-3xl">{tab.label}</h3>
              <p className="mt-2 max-w-[48ch] text-lg">{tab.intro}</p>

              <div className="mt-6 grid gap-6 md:grid-cols-[1.3fr_1fr]">
                <div>
                  <p className="font-bold">Services</p>
                  <ul className="mt-2 flex flex-col gap-2">
                    {tab.services.map((s) => (
                      <li key={s.code}>
                        <Link
                          href={`/services#${s.code}`}
                          className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface/80 px-4 py-2 hover:bg-surface"
                        >
                          <span className="min-w-0 font-bold leading-tight">{s.name}</span>
                          <span className="shrink-0 whitespace-nowrap tabular-nums">
                            {s.hourly}
                            <span className="text-base">/hr</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                {tab.week && (
                  <div className="rounded-2xl bg-surface p-5">
                    <p className="font-bold">An example week</p>
                    <ul aria-label="Days" className="mt-3 grid grid-cols-7 gap-1">
                      {WEEK.map((d) => {
                        const on = tab.week!.days.includes(d)
                        return (
                          <li
                            key={d}
                            aria-hidden={!on}
                            className={cn(
                              "flex h-10 items-center justify-center rounded-md text-sm font-bold",
                              on ? "bg-foreground text-white" : "bg-mist text-muted-foreground",
                            )}
                          >
                            {d.slice(0, 2)}
                            {on && <span className="sr-only">{` ${d}`}</span>}
                          </li>
                        )
                      })}
                    </ul>
                    <p className="mt-3">
                      {tab.week.service}, {tab.week.days.length} days of {tab.week.hours} hours
                    </p>
                    <p className="mt-1 text-3xl font-extrabold tabular-nums font-heading">
                      {tab.week.total}
                      <span className="ml-1 font-sans text-base font-normal">a week</span>
                    </p>
                  </div>
                )}
              </div>

              <p className="mt-5 text-base">{feeNote}</p>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  href={bookHref}
                  className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
                >
                  Book care
                  <ArrowRight aria-hidden className="size-5" />
                </Link>
                <Link href="/services" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                  See every price
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
