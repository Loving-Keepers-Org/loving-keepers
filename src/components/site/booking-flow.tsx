"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, Lock, MapPin, User, X } from "lucide-react"
import { cn } from "cn"
import { Mark } from "@/components/brand/mark"
import { NonClinicalNotice } from "@/components/site/non-clinical-notice"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Dropdown, formatTime } from "@/components/ui/pickers"
import { PhoneField } from "@/components/ui/phone-field"
import { AddressField } from "@/components/ui/address-field"
import { AreaWaitlist } from "@/components/site/area-waitlist"
import { formatPhone } from "@/lib/dial-codes"
import { DateStrip, TimePills, timeRange } from "@/components/site/when-pickers"
import { Textarea } from "@/components/ui/textarea"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { GoogleButton } from "@/components/auth/google-button"
import { checkAvailability, sendBooking, type Availability } from "@/app/(book)/book/actions"
import { clearDraft, loadDraft, saveDraft } from "@/lib/booking-draft"
import { estimate, type DatedRates } from "@/lib/estimate"
import { formatNaira } from "@/lib/money"
import { PACKAGE_KINDS as KINDS, PACKAGE_KIND_LABEL as KIND_LABEL, PACKAGE_PER } from "@/lib/packages"
import { servicePhoto } from "@/lib/site/service-photos"
import { HOSPITAL_SERVICE } from "@/content/services"
import { QUIZ_STORAGE_KEY, readQuizChoice } from "@/lib/quiz-choice"
import {
  BOOKING_STEPS,
  CARE_NEED_LABEL,
  CARE_NEEDS,
  CONTACT_METHOD_LABEL,
  CONTACT_METHODS,
  GENDER_LABEL,
  GENDERS,
  bookingDraftSchema,
  crossFieldProblems,
  stepOfField,
  type BookingDraft,
  type ContactMethod,
} from "@/lib/validation/booking"
import { AGE_BANDS, AGE_BAND_LABEL, CONSENT_BASES, CONSENT_BASIS_LABEL, WEEKDAYS } from "@/lib/validation/family"
import { includesSpecialNeeds } from "@/lib/care-packages"

export type FlowRates = {
  services: {
    code: string
    name: string
    description: string
    hourlyKobo: number
    minHours: number
    transportAtCost: boolean
    /** Reviewed by the team before any caregiver is shown; otherwise the family chooses straight away. */
    needsReview: boolean
    /** A care package: monthly care combining services, listed after the single services. */
    isPackage: boolean
  }[]
  packages: {
    code: string
    name: string
    kind: "shift" | "weekly" | "monthly"
    days: number
    hours: number
    serviceCode: string | null
    priceKobo: number
    specialNeedsUplift: boolean
  }[]
  areas: { id: string; name: string }[]
  feeBps: { local: number; international: number }
  specialNeedsUpliftBps: number
  careAssessmentFeeKobo: number
  dated: DatedRates
}

type FlowPackage = FlowRates["packages"][number]

type Account = { signedIn: false } | { signedIn: true; firstName: string; isFamily: boolean }

const STEP_TITLES = ["Care and timing", "Who is the care for?", "Check and send"]
const LAST = BOOKING_STEPS.length - 1
const RESUME = "/book?resume=1"
const CHILD = ["infant", "child", "teen"]
const RELATIONS: { key: BookingDraft["relationship"]; label: string }[] = [
  { key: "mum", label: "My mum" },
  { key: "dad", label: "My dad" },
  { key: "child", label: "My child" },
  { key: "me", label: "Me" },
  { key: "other", label: "Someone else" },
]
/** Cards: flat white with a soft shadow, no outline. */
const CARD = "rounded-3xl bg-surface shadow-[0_1px_2px_rgb(31_38_41/0.05),0_10px_30px_rgb(31_38_41/0.07)]"
/** Text fields match the dropdowns and calendar: taller, rounder. */
const FIELD = "min-h-12 rounded-xl px-4"

/** The plan of a service that has exactly one, such as a care package. */
function onlyPlan(packages: FlowPackage[], serviceCode: string) {
  const offered = packages.filter((p) => p.serviceCode === serviceCode)
  return offered.length === 1 ? offered[0] : undefined
}

/** The draft fields for choosing a plan. */
function planFields(p: FlowPackage) {
  return { mode: "package" as const, packageCode: p.code, packageKind: p.kind, packageDays: p.days, weekdays: p.kind === "shift" ? [] : usualDays(p.days) }
}

/** "From ₦18,000 a day" for the cheapest plan offered with a service. */
function fromPrice(packages: FlowPackage[], serviceCode: string) {
  const offered = packages.filter((p) => p.serviceCode === null || p.serviceCode === serviceCode)
  const daily = offered.filter((p) => p.kind === "shift")
  const pool = daily.length ? daily : offered
  if (!pool.length) return undefined
  const low = pool.reduce((a, b) => (b.priceKobo < a.priceKobo ? b : a))
  return `From ${formatNaira(low.priceKobo)} ${PACKAGE_PER[low.kind]}`
}

/** Weekly and monthly packages start on Monday to Friday (or the first N weekdays); easy to change. */
function usualDays(days: number) {
  return days > 0
    ? WEEKDAYS.slice(0, days)
        .map((d) => d.value)
        .sort()
    : []
}

const EMPTY: BookingDraft = {
  serviceCode: "",
  mode: "package",
  packageCode: "",
  packageKind: "",
  packageDays: 0,
  abroad: false,
  arrangement: "day",
  startDate: "",
  startTime: "09:00",
  hours: 5,
  weekdays: [],
  name: "",
  ageBand: "" as BookingDraft["ageBand"],
  areaId: "",
  address: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  lat: null,
  lng: null,
  relationship: "",
  gender: "",
  basis: "" as BookingDraft["basis"],
  consentBy: "",
  confirm: false as unknown as true,
  duties: "",
  notes: "",
  careNeeds: [],
  communication: "",
  routines: "",
  contactMethod: "" as ContactMethod,
}

/**
 * The public booking flow, in three steps: the care and when, who it is for, then check and send.
 * Nothing needs an account until the last step. The draft is kept in this browser (so it survives
 * creating an account or confirming an email) and is removed once the request is sent.
 */
export function BookingFlow({
  rates,
  minDate,
  reviewMinDate,
  maxDate,
  account,
  resume,
  initialService,
}: {
  rates: FlowRates
  minDate: string
  /** The earliest start for care the team reviews first (more notice). */
  reviewMinDate: string
  maxDate: string
  account: Account
  resume: boolean
  /** From /book?service=…, e.g. the "Request hospital support" buttons. */
  initialService?: string
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<BookingDraft>(EMPTY)
  const [step, setStep] = useState(0)
  const [picking, setPicking] = useState(true)
  const [noteOpen, setNoteOpen] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [waitlistOpen, setWaitlistOpen] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{
    tone: "error" | "info"
    text: string
    href?: string
    cta?: string
  } | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [sending, startSending] = useTransition()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Start from a saved draft, else from the home page quiz's suggestion.
  useEffect(() => {
    const saved = loadDraft()
    if (saved) {
      // Drafts saved when hourly care was still offered start again at choosing the plan.
      const hourly = saved.draft.mode !== "package" || !saved.draft.packageCode
      setDraft({ ...EMPTY, ...saved.draft, ...(hourly ? { mode: "package" as const, packageCode: "", packageKind: "" as const, packageDays: 0, weekdays: [] } : {}) })
      setStep(hourly ? 0 : resume ? LAST : Math.min(saved.step, LAST))
      setPicking(!saved.draft.serviceCode || hourly)
      setNoteOpen(Boolean(saved.draft.duties || saved.draft.notes))
    } else {
      let quiz = null
      try {
        quiz = readQuizChoice(localStorage.getItem(QUIZ_STORAGE_KEY))
        localStorage.removeItem(QUIZ_STORAGE_KEY)
      } catch {
        // storage unavailable
      }
      const svc = quiz && rates.services.find((s) => s.code === quiz.serviceCode)
      if (quiz && svc) {
        const pkg = quiz.mode === "package" ? rates.packages.find((p) => p.code === quiz.packageCode) : undefined
        setDraft({
          ...EMPTY,
          serviceCode: svc.code,
          mode: "package",
          packageCode: pkg?.code ?? "",
          packageKind: pkg?.kind ?? "",
          packageDays: pkg?.days ?? 0,
          weekdays: pkg && pkg.kind !== "shift" ? usualDays(pkg.days) : [],
          abroad: quiz.abroad === true,
        })
        setPicking(!pkg) // with the plan chosen, only the date is left on this step
      }
    }
    if (resume && account.signedIn)
      setMessage({
        tone: "info",
        text: `Welcome, ${account.firstName}. Check your request and send it.`,
      })
    // A link that names a service starts there, keeping the rest of a saved draft.
    const named = initialService && rates.services.find((s) => s.code === initialService)
    if (named && !resume) {
      setDraft((d) =>
        d.serviceCode === named.code
          ? d
          : named.isPackage && onlyPlan(rates.packages, named.code)
            ? { ...d, serviceCode: named.code, ...planFields(onlyPlan(rates.packages, named.code)!) }
            : { ...d, serviceCode: named.code, mode: "package", packageCode: "", packageKind: "", packageDays: 0, weekdays: [] },
      )
      setStep(0)
      setPicking(true)
    }
    setLoaded(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (loaded) saveDraft(draft, step)
  }, [draft, step, loaded])

  const service = rates.services.find((s) => s.code === draft.serviceCode)
  const hospital = service?.code === HOSPITAL_SERVICE
  // Everyday care is booked directly; sensitive services (and care packages, not in this list) go to the team first.
  const reviewFirst = service ? service.needsReview : true
  const pkg = draft.mode === "package" ? rates.packages.find((p) => p.code === draft.packageCode) : undefined
  const area = rates.areas.find((a) => a.id === draft.areaId)
  const price =
    service && pkg
    ? estimate({
        hourlyKobo: service.hourlyKobo,
        hours: Number(draft.hours) || service.minHours,
        packagePriceKobo: pkg?.priceKobo,
        upliftBps: pkg?.specialNeedsUplift && service.code === "special_needs_companion" ? rates.specialNeedsUpliftBps : 0,
        feeBps: draft.abroad ? rates.feeBps.international : rates.feeBps.local,
        dated: pkg && draft.startDate ? { kind: pkg.kind, startDate: draft.startDate, weekdays: draft.weekdays, rates: rates.dated } : undefined,
      })
    : null
  const per = pkg ? PACKAGE_PER[pkg.kind] : ""
  const plan = pkg ? `${KIND_LABEL[pkg.kind]}: ${pkg.name}` : ""
  const feeBps = draft.abroad ? rates.feeBps.international : rates.feeBps.local
  const priceLines: [string, number][] =
    service && price
      ? [
          [pkg ? `${KIND_LABEL[pkg.kind]} price` : "Price", price.base],
          ...(price.uplift ? ([[`Special-needs care (+${rates.specialNeedsUpliftBps / 100}%)`, price.uplift]] as [string, number][]) : []),
          ...(price.dated ? ([["Weekend and holiday rate", price.dated]] as [string, number][]) : []),
          [`Payment fee (${feeBps / 100}%)`, price.fee],
        ]
      : []

  function set<K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }))
    if (errors[key as string])
      setErrors((e) => {
        const rest = { ...e }
        delete rest[key as string]
        return rest
      })
  }

  function go(to: number) {
    setStep(to)
    setMessage(null)
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" })
      headingRef.current?.focus({ preventScroll: true })
    })
  }

  /** The problems with the fields a step owns (including the cross-field rules that touch them). */
  function problems(of: number) {
    const result = bookingDraftSchema.safeParse(draft)
    const found: Record<string, string> = {}
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = String(issue.path[0] ?? "")
        if (stepOfField(field) === of && !found[field]) found[field] = issue.message
      }
    }
    // Checks across fields, which zod skips while other fields are still unfinished.
    for (const [field, message] of Object.entries(crossFieldProblems(draft))) {
      if (stepOfField(field) === of && !found[field]) found[field] = message
    }
    return found
  }

  function showProblems(found: Record<string, string>) {
    setErrors(found)
    const first = Object.keys(found)[0]
    if (!first) return false
    if (first === "serviceCode" || first === "packageCode" || first === "arrangement") setPicking(true)
    if (first === "duties" || first === "notes") setNoteOpen(true)
    requestAnimationFrame(() => {
      const el = document.getElementById(first)
      el?.scrollIntoView({ behavior: "smooth", block: "center" })
      el?.focus({ preventScroll: true })
    })
    return true
  }

  function next() {
    if (!showProblems(problems(step))) go(step + 1)
  }

  function send() {
    setMessage(null)
    // Anything left unfinished on an earlier step (an old draft, say) sends them back to it.
    for (let i = 0; i < LAST; i++) {
      const found = problems(i)
      if (Object.keys(found).length) {
        go(i)
        setTimeout(() => showProblems(found), 50)
        return
      }
    }
    if (showProblems(problems(LAST))) return
    startSending(async () => {
      const res = await sendBooking(draft)
      if (res.ok) {
        clearDraft()
        router.push(`/account/requests/${res.requestId}?sent=1`)
        return
      }
      if (res.reason === "invalid") {
        const fe = res.fieldErrors ?? {}
        const first = Object.keys(fe)[0]
        if (first) {
          go(stepOfField(first))
          setTimeout(() => showProblems(fe), 50)
          return
        }
        setMessage({
          tone: "error",
          text: res.message ?? "We could not send your request. Try again.",
        })
        return
      }
      const links: Partial<Record<typeof res.reason, [string, string]>> = {
        "sign-in": [`/log-in?next=${encodeURIComponent(RESUME)}`, "Log in"],
        setup: [`/welcome?as=family&next=${encodeURIComponent(RESUME)}`, "Finish setting up"],
        phone: ["/verify-phone", "Confirm your number"],
      }
      const link = links[res.reason]
      setMessage({
        tone: "error",
        text: res.message,
        href: link?.[0],
        cta: link?.[1],
      })
    })
  }

  const isChild = CHILD.includes(draft.ageBand as string)
  const bases = CONSENT_BASES.filter((b) => !(isChild && b === "recipient_consent"))
  const isMe = draft.relationship === "me"
  const firstName = draft.name.trim().split(/\s+/)[0] ?? ""
  // A relationship that settles consent shows it as one line; "Change" (or a problem) opens the full choice.
  const consentCompact =
    !consentOpen &&
    !errors.basis &&
    ((["mum", "dad", "me"].includes(draft.relationship) && draft.basis === "recipient_consent") ||
      (draft.relationship === "child" && draft.basis === "parent_or_guardian"))

  function pickRelation(key: BookingDraft["relationship"]) {
    setConsentOpen(key === "other")
    setDraft((d) => {
      const next = { ...d, relationship: key }
      if (key === "mum" || key === "dad" || key === "me") {
        next.basis = "recipient_consent"
        next.consentBy = d.name.trim()
        if (key !== "me" && !d.ageBand) next.ageBand = "older_adult"
        if (CHILD.includes(d.ageBand as string)) next.ageBand = "" as BookingDraft["ageBand"]
      } else if (key === "child") {
        next.basis = "parent_or_guardian"
        if (d.basis !== "parent_or_guardian") next.consentBy = ""
        if (!CHILD.includes(d.ageBand as string)) next.ageBand = "child"
      }
      return next
    })
    setErrors((e) => {
      const rest = { ...e }
      delete rest.basis
      delete rest.consentBy
      delete rest.ageBand
      return rest
    })
  }
  const pkgChoices = service ? rates.packages.filter((p) => p.serviceCode === null || p.serviceCode === service.code) : []
  const assessment = includesSpecialNeeds(service?.code) || draft.abroad ? formatNaira(rates.careAssessmentFeeKobo) : undefined
  const feeNote = `${draft.abroad ? "Cards from abroad pay a higher payment fee." : `Cards from abroad pay ${rates.feeBps.international / 100}%.`}${assessment ? ` A one-time ${assessment} care assessment comes off your first booking.` : ""}`

  return (
    <>
      <TopBar step={step} onGo={(i) => i < step && go(i)} />

      {!loaded ? (
        <main id="main" className="min-h-[70vh]" aria-busy="true" />
      ) : (
        <main
          id="main"
          className={cn(
            "mx-auto grid gap-10 px-5 pt-8 pb-36 sm:pt-12 lg:pb-20",
            // The last step is the summary itself, so it stands alone.
            "max-w-5xl lg:grid-cols-[minmax(0,1fr)_20rem]",
            step === LAST && "pb-16",
          )}
        >
          <div className="min-w-0">
            {step > 0 && (
              <button
                type="button"
                onClick={() => go(step - 1)}
                className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-bold text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft aria-hidden className="size-4" />
                Back
              </button>
            )}
            <p className="text-base font-bold text-muted-foreground">
              Step {step + 1} of {BOOKING_STEPS.length}
            </p>
            <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-3xl leading-tight outline-none sm:text-[2.5rem]">
              {STEP_TITLES[step]}
            </h1>

            {message && (
              <div className="mt-6">
                <FormMessage tone={message.tone}>
                  {message.text}{" "}
                  {message.href && (
                    <Link href={message.href} className="font-bold underline underline-offset-4">
                      {message.cta}
                    </Link>
                  )}
                </FormMessage>
              </div>
            )}

            <div key={step} className="mt-8 flex flex-col gap-5 motion-safe:animate-[fade-in_200ms_ease-out]">
              {step === 0 && (
                <>
                  <Panel title={service && !picking ? "Care" : "What kind of care?"}>
                    {service && !picking ? (
                      <div className="flex items-center gap-4">
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl">
                          <Image src={servicePhoto(service.code)} alt="" fill sizes="56px" placeholder="blur" className="object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold leading-snug">{service.name}</p>
                          <p className="text-base text-muted-foreground">{pkg ? `${KIND_LABEL[pkg.kind]}: ${pkg.name}` : "Choose daily, weekly or monthly care"}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPicking(true)}
                          className="inline-flex min-h-11 shrink-0 items-center px-2 font-bold underline underline-offset-4"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-6">
                        <ChoiceGroup legend="What kind of care?" error={errors.serviceCode} id="serviceCode" hideLegend>
                          {[false, true].map((packages) => {
                            const list = rates.services.filter((s) => s.isPackage === packages)
                            if (!list.length) return null
                            return (
                              <div key={String(packages)} className={cn(packages && "mt-6")}>
                                {packages && (
                                  <p className="mb-2 text-base font-bold text-muted-foreground">Care packages: combined monthly care from one caregiver</p>
                                )}
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                  {list.map((s) => (
                                    <PhotoTile
                                      key={s.code}
                                      name="serviceCode"
                                      checked={draft.serviceCode === s.code}
                                      onChange={() => {
                                        setDraft((d) => ({
                                          ...d,
                                          serviceCode: s.code,
                                          // Keep the plan if it is offered for this service too. A care package has one plan: choose it.
                                          ...(rates.packages.some((p) => p.code === d.packageCode && (p.serviceCode === null || p.serviceCode === s.code))
                                            ? {}
                                            : s.isPackage && onlyPlan(rates.packages, s.code)
                                              ? planFields(onlyPlan(rates.packages, s.code)!)
                                              : { mode: "package" as const, packageCode: "", packageKind: "" as const, packageDays: 0, weekdays: [] }),
                                        }))
                                        setErrors({})
                                      }}
                                      photo={servicePhoto(s.code)}
                                      title={s.name}
                                      sub={fromPrice(rates.packages, s.code) ?? s.description}
                                    />
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </ChoiceGroup>
                        {service && !hospital && (
                          <ChoiceGroup legend="Daytime, overnight or live-in?" error={errors.arrangement} id="arrangement">
                            <Pills
                              name="arrangement"
                              value={draft.arrangement}
                              options={[
                                { value: "day", label: "Daytime" },
                                { value: "overnight", label: "Overnight" },
                                { value: "live_in", label: "Live-in" },
                              ]}
                              onChange={(v) => set("arrangement", v as BookingDraft["arrangement"])}
                            />
                            {draft.arrangement === "overnight" && (
                              <p className="mt-4 rounded-xl bg-mist p-4">
                                Overnight care isn&apos;t part of our standard prices. Tell us what you need and we will assess it and send you a quote.{" "}
                                <Link href="/build-your-care" className="font-bold underline underline-offset-4">
                                  Build your care
                                </Link>
                              </p>
                            )}
                            {draft.arrangement === "live_in" && (
                              <p className="mt-4 rounded-xl bg-mist p-4">
                                Live-in caregivers are arranged through our custom placement service, with a placement fee from ₦150,000.{" "}
                                <Link href="/custom-placement" className="font-bold underline underline-offset-4">
                                  Request a custom placement
                                </Link>
                              </p>
                            )}
                          </ChoiceGroup>
                        )}
                        {service && (hospital || draft.arrangement === "day") && (
                          <ChoiceGroup legend="Daily, weekly or monthly?" error={errors.packageCode} id="packageCode">
                            <div className="flex flex-col gap-5">
                              {KINDS.filter((k) => pkgChoices.some((p) => p.kind === k)).map((k) => (
                                <div key={k}>
                                  <p className="mb-2 text-base font-bold text-muted-foreground">{KIND_LABEL[k]}</p>
                                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {pkgChoices
                                      .filter((p) => p.kind === k)
                                      .map((p) => {
                                        const [title, detail] = splitPlanName(p.name)
                                        return (
                                          <PlanCard
                                            key={p.code}
                                            checked={draft.mode === "package" && draft.packageCode === p.code}
                                            onChange={() =>
                                              setDraft((d) => ({
                                                ...d,
                                                mode: "package",
                                                packageCode: p.code,
                                                packageKind: p.kind,
                                                packageDays: p.days,
                                                weekdays: p.kind === "shift" ? [] : usualDays(p.days),
                                              }))
                                            }
                                            title={title}
                                            sub={detail}
                                            price={formatNaira(p.priceKobo)}
                                            per={PACKAGE_PER[p.kind]}
                                          />
                                        )
                                      })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </ChoiceGroup>
                        )}
                        {service && pkg && (
                          <button
                            type="button"
                            onClick={() => setPicking(false)}
                            className="inline-flex min-h-11 items-center self-start rounded-full bg-foreground px-6 font-bold text-white hover:bg-foreground/90"
                          >
                            Done
                          </button>
                        )}
                      </div>
                    )}
                  </Panel>

                  {service && (
                    <Panel title="When">
                      <div className="flex flex-col gap-6">
                        <DateStrip
                          id="startDate"
                          label={pkg && pkg.kind !== "shift" ? "First day" : "Date"}
                          value={draft.startDate}
                          onChange={(v) => set("startDate", v)}
                          min={reviewFirst ? reviewMinDate : minDate}
                          max={maxDate}
                          error={errors.startDate}
                        />
                        <TimePills
                          id="startTime"
                          label="Start time"
                          hint="Local time in Nigeria (WAT)."
                          value={draft.startTime}
                          onChange={(v) => set("startTime", v)}
                          error={errors.startTime}
                        />
                        {pkg &&
                          pkg.kind !== "shift" && (
                            <fieldset aria-describedby={errors.weekdays ? "weekdays-error" : "weekdays-hint"}>
                              <legend id="weekdays" tabIndex={-1} className="font-bold outline-none">
                                Which days?
                              </legend>
                              <p id="weekdays-hint" className="text-base text-muted-foreground">
                                {pkg.days} days a week. {draft.weekdays.length} of {pkg.days} chosen.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                {[
                                  {
                                    label: pkg.days === 7 ? "Every day" : pkg.days === 6 ? "Mon–Sat" : pkg.days === 5 ? "Mon–Fri" : `First ${pkg.days} days`,
                                    days: usualDays(pkg.days),
                                  },
                                  ...(pkg.days < 7 ? [{ label: "Clear", days: [] as number[] }] : []),
                                ].map((q) => {
                                  const active = q.days.length > 0 && q.days.join() === draft.weekdays.join()
                                  return (
                                    <button
                                      key={q.label}
                                      type="button"
                                      onClick={() => set("weekdays", q.days)}
                                      aria-pressed={q.days.length ? active : undefined}
                                      className={cn(
                                        "inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-base font-bold transition-colors",
                                        active ? "bg-tint-sky" : "bg-mist hover:bg-line",
                                      )}
                                    >
                                      {active && <Check aria-hidden className="size-4" />}
                                      {q.label}
                                    </button>
                                  )
                                })}
                              </div>
                              <div className="mt-3 grid grid-cols-7 gap-1.5 sm:max-w-lg">
                                {WEEKDAYS.map((d) => {
                                  const on = draft.weekdays.includes(d.value)
                                  return (
                                    <button
                                      key={d.value}
                                      type="button"
                                      aria-pressed={on}
                                      aria-label={d.label}
                                      disabled={!on && draft.weekdays.length >= pkg.days}
                                      onClick={() => set("weekdays", on ? draft.weekdays.filter((x) => x !== d.value) : [...draft.weekdays, d.value].sort())}
                                      className={cn(
                                        "flex h-14 flex-col items-center justify-center rounded-2xl text-base font-bold ring-1 transition-colors disabled:opacity-35",
                                        on ? "bg-foreground text-white ring-foreground" : "bg-surface ring-line hover:ring-foreground",
                                      )}
                                    >
                                      {d.label.slice(0, 2)}
                                    </button>
                                  )
                                })}
                              </div>
                              {errors.weekdays && (
                                <p id="weekdays-error" className="mt-2 text-base font-bold text-destructive">
                                  {errors.weekdays}
                                </p>
                              )}
                            </fieldset>
                          )}
                        {draft.startDate && (
                          <p className="flex items-start gap-3 rounded-2xl bg-tint-sky/60 p-4">
                            <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
                            <span>
                              <span className="font-bold">
                                {pkg && pkg.kind !== "shift" ? "First day" : "Care"}: {formatLongDate(draft.startDate)}
                              </span>
                              <span className="block">{timeRange(draft.startTime, pkg ? pkg.hours : Number(draft.hours) || service.minHours)}</span>
                            </span>
                          </p>
                        )}
                      </div>
                    </Panel>
                  )}
                </>
              )}

              {step === 1 && (
                <>
                  <fieldset>
                    <legend className="sr-only">Who is the care for?</legend>
                    <div className="flex flex-wrap gap-2">
                      {RELATIONS.map((r) => {
                        const checked = draft.relationship === r.key
                        return (
                          <label
                            key={r.key}
                            className={cn(
                              "relative inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full px-5 font-bold ring-1 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                              checked ? "bg-foreground text-white ring-foreground" : "bg-surface ring-line hover:ring-foreground",
                            )}
                          >
                            <input type="radio" name="relationship" checked={checked} onChange={() => pickRelation(r.key)} className="sr-only" />
                            {checked && <Check aria-hidden className="size-4" />}
                            {r.label}
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>

                  <section className={cn(CARD, "p-5 sm:p-7")} aria-labelledby="person-heading">
                    <h2 id="person-heading" className="sr-only">
                      About {isMe ? "you" : "them"}
                    </h2>
                    <div className="flex items-start gap-4">
                      <span
                        aria-hidden
                        className="mt-6 flex size-14 shrink-0 items-center justify-center rounded-full bg-tint-lilac font-heading text-2xl font-extrabold max-sm:hidden"
                      >
                        {firstName ? firstName[0].toUpperCase() : <User className="size-6" />}
                      </span>
                      <div className="grid min-w-0 flex-1 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
                        <Field id="name" label={isMe ? "Your name" : "Their name"} error={errors.name}>
                          {(a) => (
                            <Input
                              {...a}
                              className={FIELD}
                              autoComplete={isMe ? "name" : "off"}
                              placeholder="What the caregiver should call them"
                              value={draft.name}
                              onChange={(e) => {
                                const next = e.target.value
                                // When they agreed themselves, the consent name follows theirs.
                                const follow = draft.basis === "recipient_consent" && (!draft.consentBy.trim() || draft.consentBy.trim() === draft.name.trim())
                                set("name", next)
                                if (follow) set("consentBy", next.trim())
                              }}
                            />
                          )}
                        </Field>
                        <Field id="ageBand" label="Age group" error={errors.ageBand}>
                          {(a) => (
                            <Dropdown
                              {...a}
                              value={draft.ageBand}
                              options={AGE_BANDS.map((b) => ({ value: b, label: AGE_BAND_LABEL[b] }))}
                              onChange={(v) => {
                                const band = v as BookingDraft["ageBand"]
                                set("ageBand", band)
                                // Children cannot consent for themselves: start from a parent or guardian.
                                if (CHILD.includes(band as string) && (!draft.basis || draft.basis === "recipient_consent")) set("basis", "parent_or_guardian")
                              }}
                            />
                          )}
                        </Field>
                        <Field id="gender" label="Gender (optional)" hint="Only if it matters for the care." error={errors.gender}>
                          {(a) => (
                            <Dropdown
                              {...a}
                              value={draft.gender}
                              placeholder="Prefer not to say"
                              options={[{ value: "", label: "Prefer not to say" }, ...GENDERS.map((g) => ({ value: g, label: GENDER_LABEL[g] }))]}
                              onChange={(v) => set("gender", v as BookingDraft["gender"])}
                            />
                          )}
                        </Field>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-col gap-5 border-t border-line pt-6">
                      <Field
                        id="address"
                        label="Home address"
                        hint="Pick from the suggestions, then add a house or flat number if it is missing. Only shared with the caregiver once you have paid."
                        error={errors.address}
                      >
                        {(a) => (
                          <AddressField
                            {...a}
                            value={draft.address}
                            onChange={(text) => {
                              set("address", text)
                              // Typed over a chosen suggestion: keep its map position only while its street is still there.
                              if (picked && !text.includes(picked)) {
                                setPicked(null)
                                setDraft((d) => ({ ...d, lat: null, lng: null, areaId: "" }))
                              }
                            }}
                            onPick={(sug) => {
                              setPicked(sug.line1)
                              setDraft((d) => ({ ...d, address: sug.text, lat: sug.lat, lng: sug.lng, areaId: sug.areaId ?? "" }))
                              setErrors((e) => {
                                const rest = { ...e }
                                delete rest.address
                                if (sug.areaId) delete rest.areaId
                                return rest
                              })
                            }}
                          />
                        )}
                      </Field>
                      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
                        <Field
                          id="areaId"
                          label="Service area"
                          hint={picked && !draft.areaId
                            ? "We couldn’t match this address to an area we serve. Check the list, or tell us where you need care below."
                            : "Choose the area that covers the home address."}
                          error={errors.areaId}
                        >
                          {(a) => (
                            <Dropdown
                              {...a}
                              value={draft.areaId}
                              options={rates.areas.map((ar) => ({ value: ar.id, label: ar.name }))}
                              onChange={(v) => set("areaId", v)}
                              icon={<MapPin aria-hidden className="size-5" />}
                            />
                          )}
                        </Field>
                      </div>
                      {waitlistOpen ? (
                        <AreaWaitlist serviceCode={draft.serviceCode} lat={draft.lat} lng={draft.lng} onClose={() => setWaitlistOpen(false)} />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setWaitlistOpen(true)}
                          className="inline-flex min-h-11 items-center self-start font-bold underline underline-offset-4"
                        >
                          Is your area not listed? Tell us where you need care
                        </button>
                      )}
                    </div>
                  </section>

                  <Panel title="Emergency contact" hint={`Someone near ${isMe ? "you" : "them"} who answers quickly.`}>
                    <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
                      <Field id="emergencyContactName" label="Name" error={errors.emergencyContactName}>
                        {(a) => (
                          <Input {...a} className={FIELD} value={draft.emergencyContactName} onChange={(e) => set("emergencyContactName", e.target.value)} />
                        )}
                      </Field>
                      <Field float="fixed" id="emergencyContactPhone" label="Mobile number" error={errors.emergencyContactPhone}>
                        {(a) => <PhoneField {...a} value={draft.emergencyContactPhone} onChange={(v) => set("emergencyContactPhone", v)} />}
                      </Field>
                    </div>
                  </Panel>

                  {consentCompact ? (
                    <section className={cn(CARD, "p-5 sm:p-7")} aria-labelledby="consent-heading">
                      <div className="flex items-start gap-3">
                        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-tint-sky">
                          <Check className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 id="consent-heading" className="text-base font-bold text-muted-foreground">
                            Consent
                          </h2>
                          <p className="font-bold">
                            {draft.basis === "parent_or_guardian"
                              ? "You are their parent or guardian"
                              : isMe
                                ? "You are booking this for yourself"
                                : `${firstName || "They"} agreed to this care`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConsentOpen(true)}
                          className="inline-flex min-h-11 shrink-0 items-center px-2 font-bold underline underline-offset-4"
                        >
                          Change
                        </button>
                      </div>
                      {draft.basis === "parent_or_guardian" && (
                        <div className="mt-5 sm:max-w-sm">
                          <Field id="consentBy" label="Your full name" error={errors.consentBy ? "Enter your full name" : undefined}>
                            {(a) => <Input {...a} className={FIELD} autoComplete="name" value={draft.consentBy} onChange={(e) => set("consentBy", e.target.value)} />}
                          </Field>
                        </div>
                      )}
                      {draft.basis !== "parent_or_guardian" && errors.consentBy && <p className="mt-2 text-base font-bold text-destructive">{errors.consentBy}</p>}
                    </section>
                  ) : (
                    <Panel title="Consent" hint={`Care only goes ahead with ${firstName ? `${firstName}'s` : "their"} agreement, or that of someone who speaks for them.`}>
                      <div className="flex flex-col gap-5">
                        <ChoiceGroup legend="Who agreed to the care?" error={errors.basis} id="basis" small>
                          <div className="grid gap-2">
                            {bases.map((b) => (
                              <Choice
                                key={b}
                                name="basis"
                                checked={draft.basis === b}
                                onChange={() => {
                                  set("basis", b)
                                  // If they agreed themselves, the name is theirs.
                                  if (b === "recipient_consent" && !draft.consentBy.trim() && draft.name.trim()) set("consentBy", draft.name.trim())
                                }}
                                title={CONSENT_BASIS_LABEL[b]}
                              />
                            ))}
                          </div>
                        </ChoiceGroup>
                        <Field
                          id="consentBy"
                          label="Name of the person who agreed"
                          hint={isChild ? "The parent, guardian or person with legal authority." : "This can be them, or you if you hold that authority."}
                          error={errors.consentBy}
                        >
                          {(a) => <Input {...a} className={FIELD} value={draft.consentBy} onChange={(e) => set("consentBy", e.target.value)} />}
                        </Field>
                      </div>
                    </Panel>
                  )}

                  {!hospital && (
                    <Panel title="What help do they need?" hint="Tick any that apply. It helps us match the right caregiver.">
                      <fieldset id="careNeeds" tabIndex={-1} className="flex flex-col outline-none">
                        <legend className="sr-only">What help do they need?</legend>
                        {CARE_NEEDS.map((n) => (
                          <CheckboxRow
                            key={n}
                            label={CARE_NEED_LABEL[n]}
                            checked={draft.careNeeds.includes(n)}
                            onChange={(e) => set("careNeeds", e.target.checked ? [...draft.careNeeds, n] : draft.careNeeds.filter((x) => x !== n))}
                          />
                        ))}
                      </fieldset>
                      {includesSpecialNeeds(service?.code) && (
                        <div className="mt-6 flex flex-col gap-5 border-t border-line pt-6">
                          <p className="text-base text-muted-foreground">
                            Every special-needs request is reviewed individually. Tell us what helps a caregiver support {firstName || "them"} well. You don&apos;t need to share medical
                            details.
                          </p>
                          <Field id="communication" label="How do they communicate?" hint="Words, signs, pictures or a device, and how they show they need something." error={errors.communication}>
                            {(a) => <Textarea {...a} className={FIELD} rows={3} maxLength={2000} value={draft.communication} onChange={(e) => set("communication", e.target.value)} />}
                          </Field>
                          <Field id="routines" label="Their routines and what helps them" hint="Daily routines, what calms them, and what to avoid." error={errors.routines}>
                            {(a) => <Textarea {...a} className={FIELD} rows={3} maxLength={2000} value={draft.routines} onChange={(e) => set("routines", e.target.value)} />}
                          </Field>
                        </div>
                      )}
                    </Panel>
                  )}

                  <details
                    id="note"
                    open={noteOpen || hospital}
                    onToggle={(e) => setNoteOpen(e.currentTarget.open)}
                    className={cn(CARD, "group [&_summary::-webkit-details-marker]:hidden")}
                  >
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 font-bold sm:px-7">
                      {hospital ? "Hospital details" : "Add a note for the caregiver (optional)"}
                      <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="flex flex-col gap-5 px-5 pb-6 sm:px-7">
                      {hospital && (
                        <p className="text-base text-muted-foreground">
                          Our caregivers keep your loved one company and help with non-clinical needs. They follow the hospital&apos;s rules and don&apos;t take the place of nurses or doctors.
                        </p>
                      )}
                      <Field
                        id="duties"
                        label={hospital ? "Which hospital, and where?" : "What should they help with?"}
                        hint={hospital ? "The hospital or facility name, its location, and the ward or room if you know it." : "For example: company, meals, a walk, school pick-up. Mention any training or experience you need."}
                        error={errors.duties}
                      >
                        {(a) => <Textarea {...a} className={FIELD} rows={3} value={draft.duties} onChange={(e) => set("duties", e.target.value)} />}
                      </Field>
                      <Field
                        id="notes"
                        label={hospital ? "Who may receive updates?" : "Anything else we should know?"}
                        hint={hospital ? "The family member authorised to receive updates, with their phone number, and anything else we should know." : "Safety or access information, such as stairs, pets or a gate, and anything else that helps us match the right caregiver."}
                        error={errors.notes}
                      >
                        {(a) => <Textarea {...a} className={FIELD} rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />}
                      </Field>
                    </div>
                  </details>
                </>
              )}

              {step === LAST && service && (
                <>
                  <div className="lg:hidden">
                    <Summary
                      minimal
                      serviceCode={service.code}
                      serviceName={service.name}
                      plan={plan}
                      date={draft.startDate}
                      time={draft.startTime}
                      who={draft.name}
                      areaName={area?.name}
                      lines={priceLines}
                      total={price?.total}
                      per={per}
                      note={feeNote}
                    />
                  </div>

                  <ReviewRows
                    rows={[
                      { step: 0, label: "Care", value: service.name, sub: plan },
                      {
                        step: 0,
                        label: "When",
                        value: draft.startDate ? formatLongDate(draft.startDate) : "No date yet",
                        sub: [
                          timeRange(draft.startTime, pkg ? pkg.hours : Number(draft.hours) || service.minHours),
                          draft.weekdays.length && pkg?.kind !== "shift" ? dayList(draft.weekdays) : "",
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      },
                      {
                        step: 1,
                        label: "Who",
                        value: draft.name,
                        sub: draft.ageBand ? AGE_BAND_LABEL[draft.ageBand as keyof typeof AGE_BAND_LABEL] : undefined,
                      },
                      { step: 1, label: "Where", value: draft.address, sub: area?.name },
                      { step: 1, label: "Emergency", value: draft.emergencyContactName, sub: formatPhone(draft.emergencyContactPhone) },
                      { step: 1, label: "Consent", value: draft.basis ? CONSENT_BASIS_LABEL[draft.basis as keyof typeof CONSENT_BASIS_LABEL] : "", sub: draft.consentBy ? `Given by ${draft.consentBy}` : undefined },
                      ...(draft.careNeeds.length && !hospital ? [{ step: 1, label: "Help with", value: draft.careNeeds.map((n) => CARE_NEED_LABEL[n]).join(" · ") }] : []),
                      ...(draft.duties || draft.notes ? [{ step: 1, label: hospital ? "Hospital details" : "Note", value: [draft.duties, draft.notes].filter(Boolean).join(" · ") }] : []),
                    ]}
                    onEdit={go}
                  />

                  <AvailabilityNote
                    draft={draft}
                    onPick={(date, time) => setDraft((d) => ({ ...d, startDate: date, startTime: time }))}
                  />

                  <section className={cn(CARD, "p-5 sm:p-7")} aria-labelledby="next-heading">
                    <h2 id="next-heading" className="text-xl">
                      What happens next
                    </h2>
                    <ol className="mt-4 flex flex-col gap-4">
                      {[
                        reviewFirst
                          ? `Our team reviews your request, may call you, and sends you up to 3 checked caregivers${area ? ` near ${area.name}` : ""}.`
                          : `You see checked caregivers${area ? ` near ${area.name}` : ""} who are free at your times, with their experience and ratings.`,
                        "You choose who you like, then pay by card or bank transfer. Nothing is charged before that. Your caregiver confirms in the app.",
                        `Care starts${draft.startDate ? ` on ${formatDate(draft.startDate)}` : ""}, and you can follow every visit in your account.`,
                      ].map((t, i) => (
                        <li key={t} className="flex gap-3">
                          <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mist text-sm font-bold">
                            {i + 1}
                          </span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ol>
                    {assessment && <p className="mt-4 text-base text-muted-foreground">A one-time {assessment} care assessment is paid before the first booking and taken off its price.</p>}
                  </section>

                  <NonClinicalNotice />

                  <Panel title="How should we contact you?" hint="About this request. We may also email you updates.">
                    <ChoiceGroup legend="How should we contact you?" error={errors.contactMethod} id="contactMethod" hideLegend>
                      <Pills
                        name="contactMethod"
                        value={draft.contactMethod}
                        options={CONTACT_METHODS.map((m) => ({ value: m, label: CONTACT_METHOD_LABEL[m] }))}
                        onChange={(v) => set("contactMethod", v as ContactMethod)}
                      />
                    </ChoiceGroup>
                  </Panel>

                  <section className={cn(CARD, "p-5 sm:p-7")} aria-label="Send your request">
                    <label className="flex min-h-11 cursor-pointer items-start gap-3">
                      <input
                        id="confirm"
                        type="checkbox"
                        className="mt-0.5 size-6 shrink-0 accent-[var(--accent)]"
                        checked={draft.confirm === true}
                        onChange={(e) => set("confirm", e.target.checked as true)}
                        aria-describedby={errors.confirm ? "confirm-points confirm-error" : "confirm-points"}
                      />
                      <span className="font-bold">I confirm that:</span>
                    </label>
                    <ul id="confirm-points" className="mt-2 ml-9 flex list-disc flex-col gap-1.5 pl-5 text-base">
                      <li>the information I have given is accurate to the best of my knowledge, and the person who needs care (or whoever speaks for them) agrees to it;</li>
                      <li>sending my request does not confirm a booking: it is confirmed only once I have chosen a caregiver and paid;</li>
                      <li>caregivers do not provide nursing, medical, therapy or clinical services;</li>
                      <li>
                        I agree to the{" "}
                        <Link href="/privacy" target="_blank" className="underline underline-offset-2">
                          Privacy Policy
                        </Link>{" "}
                        and{" "}
                        <Link href="/terms" target="_blank" className="underline underline-offset-2">
                          Terms and Conditions
                        </Link>
                        .
                      </li>
                    </ul>
                    {errors.confirm && (
                      <p id="confirm-error" className="mt-1 text-base font-bold text-destructive">
                        {errors.confirm}
                      </p>
                    )}
                    <SendPanel account={account} sending={sending} onSend={send} />
                  </section>
                </>
              )}
            </div>

            {step < LAST && (
              <div className="mt-8 max-lg:hidden">
                <ContinueButton onClick={next} />
              </div>
            )}
          </div>

          <aside className="max-lg:hidden">
            <Summary
              minimal={step === LAST}
              serviceCode={service?.code}
              serviceName={service?.name}
              plan={plan}
              date={draft.startDate}
              time={draft.startTime}
              who={draft.name}
              areaName={area?.name}
              lines={priceLines}
              total={price?.total}
              per={per}
              note={feeNote}
            />
          </aside>
        </main>
      )}

      {/* Phones: the price and the next step stay in reach. */}
      {loaded && step < LAST && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
            <p className="min-w-0 leading-tight">
              {price ? (
                <>
                  <span className="block text-xl font-semibold tabular-nums">{formatNaira(price.total)}</span>
                  <span className="text-sm text-muted-foreground">{per}, estimated</span>
                </>
              ) : (
                <span className="text-base text-muted-foreground">Choose your care</span>
              )}
            </p>
            <ContinueButton onClick={next} />
          </div>
        </div>
      )}
    </>
  )
}

function TopBar({ step, onGo }: { step: number; onGo: (i: number) => void }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5">
        <Link href="/" className="inline-flex min-h-11 shrink-0 items-center gap-2 font-heading text-lg font-extrabold text-accent">
          <Mark className="size-7" />
          <span className="max-sm:sr-only">Loving Keepers</span>
        </Link>

        <nav aria-label="Booking steps" className="min-w-0">
          <ol className="flex items-center gap-1 sm:gap-2">
            {BOOKING_STEPS.map((s, i) => (
              <li key={s.key} className="flex items-center gap-1 sm:gap-2">
                {i > 0 && <span aria-hidden className={cn("h-px w-4 sm:w-8", i <= step ? "bg-foreground" : "bg-line")} />}
                <button
                  type="button"
                  onClick={() => onGo(i)}
                  disabled={i >= step}
                  aria-current={i === step ? "step" : undefined}
                  className="flex min-h-11 items-center gap-2 rounded-full px-1 disabled:cursor-default"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full text-sm font-bold transition-colors",
                      i < step ? "bg-foreground text-white" : i === step ? "bg-foreground text-white ring-4 ring-mist" : "bg-mist text-muted-foreground",
                    )}
                  >
                    {i < step ? <Check className="size-4" /> : i + 1}
                  </span>
                  <span className={cn("text-base font-bold max-md:sr-only", i === step ? "text-foreground" : "text-muted-foreground")}>{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <Link
          href="/"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 font-bold text-muted-foreground hover:text-foreground"
          aria-label="Save and exit"
        >
          <span className="max-sm:hidden">Save and exit</span>
          <X aria-hidden className="size-5" />
        </Link>
      </div>
    </header>
  )
}

function Pills({ name, value, options, onChange }: { name: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const checked = value === o.value
        return (
          <label
            key={o.value}
            className={cn(
              "relative inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full px-5 font-bold ring-1 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              checked ? "bg-foreground text-white ring-foreground" : "bg-surface ring-line hover:ring-foreground",
            )}
          >
            <input type="radio" name={name} checked={checked} onChange={() => onChange(o.value)} className="sr-only" />
            {checked && <Check aria-hidden className="size-4" />}
            {o.label}
          </label>
        )
      })}
    </div>
  )
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={cn(CARD, "p-5 sm:p-7")}>
      <h2 className="text-xl">{title}</h2>
      {hint && <p className="mt-1 text-base text-muted-foreground">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function ContinueButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-primary px-7 text-lg font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
    >
      Continue
      <ArrowRight aria-hidden className="size-5" />
    </button>
  )
}

function ChoiceGroup({
  legend,
  error,
  id,
  small,
  hideLegend,
  children,
}: {
  legend: string
  error?: string
  id: string
  small?: boolean
  /** When the panel's own heading already says it. */
  hideLegend?: boolean
  children: React.ReactNode
}) {
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend id={id} tabIndex={-1} className={cn("mb-3 font-bold outline-none", !small && "text-lg", hideLegend && "sr-only")}>
        {legend}
      </legend>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-base font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** "Weekly, live-out (5 days × 8 hours)" → ["Weekly, live-out", "5 days × 8 hours"]. */
function splitPlanName(name: string): [string, string | undefined] {
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/)
  return m ? [m[1], m[2]] : [name, undefined]
}

const pickRing =
  "cursor-pointer ring-1 transition-[box-shadow,background-color,transform] duration-150 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring active:scale-[0.99]"

function PhotoTile({
  name,
  checked,
  onChange,
  photo,
  title,
  sub,
}: {
  name: string
  checked: boolean
  onChange: () => void
  photo: StaticImageData
  title: string
  sub: string
}) {
  return (
    <label
      className={cn(
        pickRing,
        "group flex flex-col overflow-hidden rounded-2xl bg-surface",
        checked ? "ring-2 ring-foreground" : "ring-line hover:ring-foreground/50",
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span className="relative block aspect-[4/3] overflow-hidden bg-mist">
        <Image
          src={photo}
          alt=""
          fill
          sizes="(min-width: 640px) 200px, 45vw"
          placeholder="blur"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span
          aria-hidden
          className={cn(
            "absolute top-2 right-2 flex size-7 items-center justify-center rounded-full transition-colors",
            checked ? "bg-foreground text-white" : "bg-white/85 ring-1 ring-black/10",
          )}
        >
          {checked && <Check className="size-4" />}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-0.5 p-3">
        <span className="font-bold leading-snug">{title}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{sub}</span>
      </span>
    </label>
  )
}

function PlanCard({
  checked,
  onChange,
  title,
  sub,
  price,
  per,
}: {
  checked: boolean
  onChange: () => void
  title: string
  sub?: string
  price: string
  per: string
}) {
  return (
    <label
      className={cn(pickRing, "flex flex-col rounded-2xl p-4", checked ? "bg-mist ring-2 ring-foreground" : "bg-surface ring-line hover:ring-foreground/50")}
    >
      <input type="radio" name="plan" checked={checked} onChange={onChange} className="sr-only" />
      <span className="flex items-start justify-between gap-2">
        <span className="font-bold leading-snug">{title}</span>
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2",
            checked ? "border-foreground bg-foreground text-white" : "border-input",
          )}
        >
          {checked && <Check className="size-3.5" />}
        </span>
      </span>
      {sub && <span className="mt-0.5 text-sm text-muted-foreground">{sub}</span>}
      <span className="mt-auto pt-3">
        <span className="block font-semibold tabular-nums">{price}</span>
        <span className="block text-sm text-muted-foreground">{per}</span>
      </span>
    </label>
  )
}

function Choice({
  name,
  checked,
  onChange,
  title,
  sub,
  aside,
}: {
  name: string
  checked: boolean
  onChange: () => void
  title: string
  sub?: string
  aside?: string
}) {
  return (
    <label
      className={cn(
        "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition-[box-shadow,background-color] duration-150 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
        checked ? "bg-mist ring-2 ring-foreground" : "ring-line hover:ring-foreground",
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span
        aria-hidden
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
          checked ? "border-foreground bg-foreground text-white" : "border-input",
        )}
      >
        {checked && <Check className="size-3.5" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold leading-snug">{title}</span>
        {sub && <span className="text-base text-muted-foreground">{sub}</span>}
      </span>
      {aside && <span className="shrink-0 text-base font-bold tabular-nums">{aside}</span>}
    </label>
  )
}

function ReviewRows({ rows, onEdit }: { rows: { step: number; label: string; value: string; sub?: string }[]; onEdit: (step: number) => void }) {
  return (
    <section className={cn(CARD, "p-5 sm:p-7")} aria-labelledby="review-heading">
      <h2 id="review-heading" className="text-xl">
        Your request
      </h2>
      <dl className="mt-2 divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3.5 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
            <dt className="col-start-1 row-start-1 self-center text-base text-muted-foreground sm:self-start sm:pt-0.5">{r.label}</dt>
            <dd className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <span className="block font-bold break-words">{r.value || "–"}</span>
              {r.sub && <span className="block text-base break-words text-muted-foreground">{r.sub}</span>}
            </dd>
            <button
              type="button"
              onClick={() => onEdit(r.step)}
              aria-label={`Edit ${r.label.toLowerCase()}`}
              className="col-start-2 row-start-1 -my-2.5 inline-flex min-h-11 items-center px-1 font-bold underline underline-offset-4 sm:col-start-3"
            >
              Edit
            </button>
          </div>
        ))}
      </dl>
    </section>
  )
}

function SendPanel({ account, sending, onSend }: { account: Account; sending: boolean; onSend: () => void }) {
  if (account.signedIn && account.isFamily) {
    return (
      <button
        type="button"
        onClick={onSend}
        disabled={sending}
        aria-busy={sending}
        className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 text-lg font-bold text-primary-foreground hover:bg-accent-hover disabled:opacity-60"
      >
        {sending ? "Sending…" : "Submit care request"}
        {!sending && <ArrowRight aria-hidden className="size-5" />}
      </button>
    )
  }
  return (
    <div className="mt-5 rounded-2xl bg-mist p-5">
      <p className="flex items-center gap-2 font-bold">
        <Lock aria-hidden className="size-4" />
        Last step: create your account to send this
      </p>
      <p className="mt-1 text-base text-muted-foreground">Your answers stay saved on this device and you come straight back here.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <GoogleButton next={RESUME} />
        <Link
          href={`/sign-up?next=${encodeURIComponent(RESUME)}`}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground hover:bg-accent-hover"
        >
          Create an account
        </Link>
        <Link
          href={`/log-in?next=${encodeURIComponent(RESUME)}`}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-surface px-6 text-lg font-bold ring-1 ring-line hover:ring-foreground"
        >
          Log in
        </Link>
      </div>
    </div>
  )
}

function Summary(p: {
  /** Only the care and the price: for the last step, where the details are listed beside it. */
  minimal?: boolean
  serviceCode?: string
  serviceName?: string
  plan?: string
  date: string
  time: string
  who: string
  areaName?: string
  lines: [string, number][]
  total?: number
  per: string
  note: string
}) {
  const rows: {
    icon: React.ComponentType<{ className?: string }>
    value?: string
    empty: string
  }[] = [
    {
      icon: CalendarDays,
      value: p.date ? `${formatDate(p.date)}, ${formatTime(p.time)}` : undefined,
      empty: "Start date",
    },
    { icon: User, value: p.who || undefined, empty: "Who it is for" },
    { icon: MapPin, value: p.areaName, empty: "Area" },
  ]
  return (
    <div className={cn(CARD, "overflow-hidden lg:sticky lg:top-24")}>
      <div className="flex items-center gap-4 p-5">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-mist">
          {p.serviceCode && <Image src={servicePhoto(p.serviceCode)} alt="" fill sizes="80px" placeholder="blur" className="object-cover" />}
        </div>
        <div className="min-w-0">
          <p className="font-bold leading-snug">{p.serviceName ?? "Your care"}</p>
          {p.plan && <p className="mt-0.5 text-base text-muted-foreground">{p.plan}</p>}
        </div>
      </div>

      <ul className={cn("mx-5 flex flex-col gap-3 border-t border-line py-4 text-base", p.minimal && "hidden")}>
        {rows.map(({ icon: Icon, value, empty }) => (
          <li key={empty} className="flex items-center gap-3">
            <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            {value ? <span>{value}</span> : <span className="text-muted-foreground">{empty}</span>}
          </li>
        ))}
      </ul>

      <div className="mx-5 border-t border-line py-4">
        <PriceDetails lines={p.lines} total={p.total} per={p.per} compact />
      </div>
      <p className="px-5 pb-5 text-sm text-muted-foreground">{p.note}</p>
    </div>
  )
}

/** The price, line by line, then the total. */
function PriceDetails({ lines, total, per, compact }: { lines: [string, number][]; total?: number; per: string; compact?: boolean }) {
  return (
    <div>
      <p className="font-bold">Price details</p>
      {lines.length > 0 ? (
        <>
          <dl className="mt-3 flex flex-col gap-2 text-base">
            {lines.map(([label, kobo]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="min-w-0 text-muted-foreground">{label}</dt>
                <dd className="shrink-0 tabular-nums">{formatNaira(kobo)}</dd>
              </div>
            ))}
          </dl>
          <div className={cn("mt-3 flex items-baseline justify-between gap-4 border-t border-line pt-3", !compact && "text-lg")}>
            <p className="font-bold">Total {per}</p>
            <p className="font-semibold tabular-nums">{total !== undefined ? formatNaira(total) : "–"}</p>
          </div>
        </>
      ) : (
        <p className="mt-2 text-base text-muted-foreground">Choose your care to see the price.</p>
      )}
    </div>
  )
}

function dayList(days: number[]) {
  return WEEKDAYS.filter((d) => days.includes(d.value))
    .map((d) => d.label.slice(0, 3))
    .join(", ")
}

function formatLongDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`))
}

/**
 * Before sending: how many caregivers are free for these times, and when nobody is, the nearest
 * times when someone is, so the family can move the start instead of waiting for a "no".
 */
function AvailabilityNote({ draft, onPick }: { draft: BookingDraft; onPick: (date: string, time: string) => void }) {
  const [result, setResult] = useState<Availability | null>(null)
  const query = {
    serviceCode: draft.serviceCode,
    packageCode: draft.packageCode,
    areaId: draft.areaId,
    lat: draft.lat,
    lng: draft.lng,
    ageBand: draft.ageBand,
    startDate: draft.startDate,
    startTime: draft.startTime,
    weekdays: draft.weekdays,
  }
  const key = JSON.stringify(query)
  useEffect(() => {
    let live = true
    setResult(null)
    checkAvailability(JSON.parse(key))
      .then((r) => live && setResult(r))
      .catch(() => live && setResult(null))
    return () => {
      live = false
    }
  }, [key])

  if (!result) return null
  if (result.free > 0) {
    const n = result.free === 1 ? "1 checked caregiver is" : `${result.free} checked caregivers are`
    return (
      <FormMessage tone="info">
        {result.review
          ? `${n} free at these times. Our team reviews your request first, then sends you caregivers to choose from.`
          : `${n} free at these times. You choose one as soon as you send your request.`}
      </FormMessage>
    )
  }
  return (
    <section className={cn(CARD, "p-5 sm:p-7")} aria-labelledby="availability-heading" role="status">
      <h2 id="availability-heading" className="text-xl">
        No caregivers are free at these times yet
      </h2>
      {result.alternatives.length > 0 ? (
        <>
          <p className="mt-2">Someone is free at these times. Choose one to change your start:</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {result.alternatives.map((a) => (
              <li key={`${a.date}-${a.time}`}>
                <button
                  type="button"
                  onClick={() => onPick(a.date, a.time)}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-4 font-bold hover:bg-mist"
                >
                  {formatDate(a.date)}, {formatTime(a.time)}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-2">Try another day or start time.</p>
      )}
      <p className="mt-4 text-base text-muted-foreground">You can still send it as it is, and our team will look for someone.</p>
    </section>
  )
}

function formatDate(iso: string) {
  if (!iso) return ""
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`))
}
