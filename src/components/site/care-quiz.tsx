"use client"

import { useEffect, useRef, useState } from "react"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, CalendarDays, CalendarRange, Globe, MapPin, Pencil, RotateCcw, Sun } from "lucide-react"
import { cn } from "cn"
import { applyBps, formatNaira } from "@/lib/money"
import { PACKAGE_PER } from "@/lib/packages"
import { QUIZ_STORAGE_KEY, type QuizChoice } from "@/lib/quiz-choice"

export type QuizAudience = {
  key: string
  label: string
  intro: string
  photo: StaticImageData
  photoAlt: string
  /** Where the people are in the photo, as a CSS object-position, so cropping keeps them in view. */
  photoFocus?: string
  tint: "marigold" | "lilac" | "sky" | "coral"
  /** The service we suggest first, then others that suit. */
  serviceCode: string
  alsoCodes: string[]
  specialNeeds: boolean
}

export type QuizRates = {
  services: Record<string, { name: string; hourlyKobo: number; minHours: number; transportAtCost: boolean }>
  /** Keyed by package code, in rate card order. */
  packages: Record<string, { name: string; kind: "shift" | "weekly" | "monthly"; serviceCode: string | null; priceKobo: number; specialNeedsUplift: boolean }>
  feeBps: { local: number; international: number }
  specialNeedsUpliftBps: number
  careAssessmentFeeKobo: number
  minHours: number
}

type Often = "shift" | "weekly" | "monthly"

/** The first plan of that kind offered for the service, with its code. */
function planFor(rates: QuizRates, serviceCode: string, kind: Often) {
  const hit = Object.entries(rates.packages).find(([, p]) => p.kind === kind && (p.serviceCode === null || p.serviceCode === serviceCode))
  return hit ? { code: hit[0], ...hit[1] } : undefined
}

const TINT: Record<QuizAudience["tint"], string> = {
  marigold: "bg-tint-marigold",
  lilac: "bg-tint-lilac",
  sky: "bg-tint-sky",
  coral: "bg-tint-coral",
}

const OFTEN: { key: Often; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "shift", label: "Daily", hint: "One 8-hour day of care", icon: Sun },
  { key: "weekly", label: "Weekly", hint: "Five days, 8 hours a day", icon: CalendarDays },
  { key: "monthly", label: "Monthly", hint: "Twenty days a month, 8 hours a day", icon: CalendarRange },
]

const STEPS = ["Who needs care?", "How often do you need care?", "Where are you paying from?"]

/**
 * "Find the right care": three quick questions, then a suggested service and booking with its
 * price from the live rate card (the same sums as the price estimator). "Book care" keeps the
 * answers in this browser so the request form can start from them after sign-up.
 */
export function CareQuiz({
  id,
  audiences,
  rates,
  bookHref,
}: {
  id?: string
  audiences: QuizAudience[]
  rates: QuizRates
  bookHref: string
}) {
  const [step, setStep] = useState(0)
  const [who, setWho] = useState<QuizAudience | null>(null)
  const [often, setOften] = useState<Often | null>(null)
  const [abroad, setAbroad] = useState<boolean | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)

  // Move focus to the new question so keyboard and screen reader users follow along.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus({ preventScroll: true })
    moved.current = true
  }, [step])

  const oftenChoices = OFTEN.filter((o) => Object.values(rates.packages).some((p) => p.kind === o.key))
  const done = step === STEPS.length

  function restart() {
    setWho(null)
    setOften(null)
    setAbroad(null)
    setStep(0)
  }

  return (
    <section id={id} className="bg-bg">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-bold text-muted-foreground">Find the right care</p>
            <h2 className="mt-1 text-4xl leading-[1.05] sm:text-5xl">Three quick questions</h2>
          </div>
          {!done && <Progress step={step} />}
        </div>

        <div aria-live="polite" className="mt-8">
          {!done ? (
            <div key={step} className="motion-safe:animate-[fade-in_250ms_ease-out]">
              <div className="flex items-center gap-3">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep(step - 1)}
                    aria-label="Back to the previous question"
                    className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-foreground hover:bg-mist"
                  >
                    <ArrowLeft aria-hidden className="size-5" />
                  </button>
                )}
                <h3 ref={headingRef} tabIndex={-1} className="text-2xl outline-none sm:text-3xl">
                  {STEPS[step]}
                </h3>
              </div>

              {step === 0 && (
                <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                  {audiences.map((a) => (
                    <li key={a.key}>
                      <button
                        type="button"
                        aria-pressed={who?.key === a.key}
                        onClick={() => {
                          setWho(a)
                          setStep(1)
                        }}
                        className={cn(
                          "group flex h-full w-full flex-col overflow-hidden rounded-[1.5rem] bg-surface text-left ring-1 ring-line transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_12px_30px_rgb(31_38_41/0.12)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                          who?.key === a.key && "ring-4 ring-foreground",
                        )}
                      >
                        <span className="relative block aspect-[4/3] w-full">
                          <Image
                            src={a.photo}
                            alt=""
                            placeholder="blur"
                            fill
                            sizes="(min-width: 1024px) 300px, 50vw"
                            className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            style={{ objectPosition: a.photoFocus ?? "50% 40%" }}
                          />
                        </span>
                        <span className="flex flex-1 items-center justify-between gap-2 px-4 py-3 sm:py-4">
                          <span className="text-lg leading-tight font-bold sm:text-xl">{a.label}</span>
                          <ArrowRight aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-foreground" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {step === 1 && (
                <Choices
                  items={oftenChoices.map((o) => ({ key: o.key, label: o.label, hint: o.hint, icon: o.icon }))}
                  selected={often}
                  onPick={(k) => {
                    setOften(k as Often)
                    setStep(2)
                  }}
                />
              )}

              {step === 2 && (
                <Choices
                  items={[
                    { key: "ng", label: "From Nigeria", hint: "A card issued in Nigeria, or bank transfer", icon: MapPin },
                    { key: "abroad", label: "From abroad", hint: "A card issued outside Nigeria", icon: Globe },
                  ]}
                  selected={abroad === null ? null : abroad ? "abroad" : "ng"}
                  onPick={(k) => {
                    setAbroad(k === "abroad")
                    setStep(3)
                  }}
                />
              )}
            </div>
          ) : (
            who &&
            often &&
            abroad !== null && (
              <Result
                headingRef={headingRef}
                who={who}
                often={often}
                abroad={abroad}
                rates={rates}
                bookHref={bookHref}
                onEdit={setStep}
                onRestart={restart}
              />
            )
          )}
        </div>
      </div>
    </section>
  )
}

function Progress({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-bold tabular-nums">
        {step + 1} of {STEPS.length}
      </span>
      <ol aria-hidden className="flex gap-1.5">
        {STEPS.map((s, i) => (
          <li key={s} className={cn("h-2 w-8 rounded-full transition-colors duration-300", i <= step ? "bg-foreground" : "bg-line")} />
        ))}
      </ol>
    </div>
  )
}

function Choices({
  items,
  selected,
  onPick,
}: {
  items: { key: string; label: string; hint?: string; icon: React.ComponentType<{ className?: string }> }[]
  selected: string | null
  onPick: (key: string) => void
}) {
  return (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
      {items.map(({ key, label, hint, icon: Icon }) => (
        <li key={key}>
          <button
            type="button"
            aria-pressed={selected === key}
            onClick={() => onPick(key)}
            className={cn(
              "group flex min-h-20 w-full items-center gap-4 rounded-2xl bg-surface p-4 text-left ring-1 ring-line transition-[box-shadow,transform] duration-150 hover:shadow-[0_8px_24px_rgb(31_38_41/0.10)] hover:ring-foreground active:translate-y-px sm:p-5",
              selected === key && "ring-2 ring-foreground",
            )}
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-mist">
              <Icon aria-hidden className="size-6" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-lg font-bold leading-tight">{label}</span>
              {hint && <span className="text-base text-muted-foreground">{hint}</span>}
            </span>
            <ArrowRight aria-hidden className="size-5 shrink-0 opacity-40 transition-[opacity,transform] duration-150 group-hover:translate-x-1 group-hover:opacity-100" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Result({
  headingRef,
  who,
  often,
  abroad,
  rates,
  bookHref,
  onEdit,
  onRestart,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>
  who: QuizAudience
  often: Often
  abroad: boolean
  rates: QuizRates
  bookHref: string
  onEdit: (step: number) => void
  onRestart: () => void
}) {
  const service = rates.services[who.serviceCode]
  const pkg = planFor(rates, who.serviceCode, often)
  if (!service || !pkg) return null

  // The same sums as the price estimator: base price, special-needs uplift on monthly packages,
  // then the payment and protection fee for where the card was issued.
  const base = pkg.priceKobo
  const uplift = who.specialNeeds && pkg.specialNeedsUplift ? applyBps(base, rates.specialNeedsUpliftBps) : 0
  const feeBps = abroad ? rates.feeBps.international : rates.feeBps.local
  const fee = applyBps(base + uplift, feeBps)
  const total = base + uplift + fee
  const per = PACKAGE_PER[pkg.kind]
  const plan = pkg.name

  const answers: { label: string; step: number }[] = [
    { label: who.label, step: 0 },
    { label: OFTEN.find((o) => o.key === often)?.label ?? "", step: 1 },
    { label: abroad ? "Paying from abroad" : "Paying from Nigeria", step: 2 },
  ]

  const packageCode = pkg.code
  function keepChoice() {
    const choice: QuizChoice = {
      serviceCode: who.serviceCode,
      mode: "package",
      packageCode,
      hours: Math.max(service.minHours, rates.minHours),
      abroad,
      savedAt: Date.now(),
    }
    try {
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(choice))
    } catch {
      // Private browsing or storage full: the booking form simply starts empty.
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl overflow-hidden rounded-[2rem] bg-surface shadow-[0_24px_60px_rgb(31_38_41/0.10)] ring-1 ring-line motion-safe:animate-[fade-in_300ms_ease-out] sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="relative min-h-48 sm:min-h-full">
        <Image src={who.photo} alt={who.photoAlt} placeholder="blur" fill sizes="(min-width: 640px) 300px, 100vw" className="object-cover object-[50%_30%]" />
      </div>

      <div className="flex flex-col p-6 sm:p-8">
        <p className={cn("inline-flex self-start rounded-full px-3 py-1 text-base font-bold", TINT[who.tint])}>We suggest</p>
        <h3 ref={headingRef} tabIndex={-1} className="mt-3 text-3xl leading-tight outline-none">
          {service.name}
        </h3>
        <p className="mt-1 text-muted-foreground">{plan}</p>

        <p className="mt-5 font-heading text-4xl font-extrabold tabular-nums">
          {formatNaira(total)} <span className="font-sans text-lg font-normal text-muted-foreground">{per}</span>
        </p>
        <p className="mt-1 text-base text-muted-foreground">Check availability in your area when you book. You pay nothing until you choose a caregiver.</p>

        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Your answers">
          {answers.map((a) => (
            <li key={a.step}>
              <button
                type="button"
                onClick={() => onEdit(a.step)}
                aria-label={`Change: ${a.label}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-background px-3 text-base ring-1 ring-line hover:ring-foreground"
              >
                {a.label}
                <Pencil aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link
            href={bookHref}
            onClick={keepChoice}
            className="inline-flex min-h-13 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-7 text-lg font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px max-sm:w-full"
          >
            Continue to booking
            <ArrowRight aria-hidden className="size-5" />
          </Link>
          <button type="button" onClick={onRestart} className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4">
            <RotateCcw aria-hidden className="size-4" />
            Start again
          </button>
        </div>
      </div>
    </div>
  )
}
