"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { sendCustomCareRequest } from "@/app/(site)/build-your-care/actions"
import { RadioGroup } from "@/components/shift/choice"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Chips } from "@/components/ui/chips"
import { Field, FieldRow } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { DatePicker, Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { formatNaira } from "@/lib/money"
import { PACKAGE_PER } from "@/lib/packages"
import { guestToken } from "@/lib/support/shared"
import { AGE_BANDS, AGE_BAND_LABEL, LANGUAGES } from "@/lib/validation/caregiver"
import {
  ARRANGEMENTS,
  CONTACT_METHODS,
  DURATIONS,
  GENDERS,
  RECIPIENTS,
  customCareSchema,
  isScheduled,
  standardFit,
  type CustomCareInput,
} from "@/lib/validation/custom-care"
import { WEEKDAYS } from "@/lib/validation/family"
import { addDays } from "@/lib/validation/quote"

export type CustomCareOffer = {
  services: { code: string; name: string; description: string }[]
  carePackages: { code: string; name: string; components: string[] }[]
  packages: { serviceCode: string | null; kind: "shift" | "weekly" | "monthly"; days: number; hours: number; priceKobo: number }[]
}

type Form = Omit<CustomCareInput, "consent" | "recipient" | "ageBand" | "arrangement" | "duration"> & {
  recipient: CustomCareInput["recipient"] | null
  ageBand: string
  arrangement: CustomCareInput["arrangement"] | null
  duration: CustomCareInput["duration"] | null
  consent: boolean
}

const EMPTY: Form = {
  services: [],
  recipient: null,
  ageBand: "",
  location: "",
  arrangement: null,
  weekdays: [],
  startTime: "",
  hoursPerDay: "",
  duration: null,
  startOn: "",
  caregiverGender: "any",
  languages: "",
  experience: "",
  careNeeds: "",
  budget: "",
  other: "",
  fullName: "",
  email: "",
  phone: "",
  contactMethod: "phone",
  abroad: false,
  consent: false,
  website: "",
}

const HOURS = Array.from({ length: 24 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} ${i ? "hours" : "hour"}` }))
const EXPERIENCE = ["Dementia", "Stroke recovery", "Limited mobility", "Autism or special needs", "Newborns and new mothers"] as const
const PER = [
  { value: "a day", label: "a day" },
  { value: "a week", label: "a week" },
  { value: "a month", label: "a month" },
]

const TIMES = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2)
  const m = i % 2 ? "30" : "00"
  const value = `${String(h).padStart(2, "0")}:${m}`
  const label = `${h % 12 || 12}${m === "30" ? ":30" : ""} ${h < 12 ? "am" : "pm"}`
  return { value, label: h === 12 && m === "00" ? "12 noon" : h === 0 && m === "00" ? "12 midnight" : label }
})

/** The Build your care form. Care that fits a standard plan is pointed to the booking flow as it is filled in. */
export function CustomCareForm({ offer, today }: { offer: CustomCareOffer; today: string }) {
  const [f, setF] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [langs, setLangs] = useState<string[]>([])
  const [langOther, setLangOther] = useState("")
  const [exp, setExp] = useState<string[]>([])
  const [expMore, setExpMore] = useState("")
  const [budgetAmount, setBudgetAmount] = useState("")
  const [budgetPer, setBudgetPer] = useState("a month")

  const setLanguages = (picked: string[], other: string) => {
    setLangs(picked)
    setLangOther(other)
    set("languages", [...picked, other.trim()].filter(Boolean).join(", "))
  }
  const setExperience = (picked: string[], more: string) => {
    setExp(picked)
    setExpMore(more)
    set("experience", [...picked, more.trim()].filter(Boolean).join("; "))
  }
  const setBudget = (amount: string, per: string) => {
    const digits = amount.replace(/[^\d]/g, "")
    setBudgetAmount(digits ? Number(digits).toLocaleString("en-NG") : "")
    setBudgetPer(per)
    set("budget", digits ? `₦${Number(digits).toLocaleString("en-NG")} ${per}` : "")
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))
  }

  const fit = f.arrangement ? standardFit({ ...f, arrangement: f.arrangement, duration: f.duration ?? "not_sure" }, offer) : null
  const fitName = fit ? (offer.services.find((s) => s.code === fit) ?? offer.carePackages.find((p) => p.code === fit))?.name : null
  const fitFrom = fit
    ? offer.packages.filter((p) => p.serviceCode === fit).reduce<CustomCareOffer["packages"][number] | null>((a, b) => (!a || b.priceKobo < a.priceKobo ? b : a), null)
    : null

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    const parsed = customCareSchema.safeParse({ ...f, guestToken: guestToken() })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      document.getElementById(`cc-${Object.keys(next)[0]}`)?.focus()
      return
    }
    start(async () => {
      const res = await sendCustomCareRequest(parsed.data)
      if (res.ok) {
        setDone(res.firstName)
        window.scrollTo({ top: document.getElementById("request")?.offsetTop ?? 0, behavior: "smooth" })
      } else {
        setErrors(res.fieldErrors ?? {})
        setMessage(res.message ?? (res.fieldErrors ? "Check the fields marked below." : null))
      }
    })
  }

  if (done) {
    return (
      <div role="status" className="rounded-[20px] bg-surface p-6 sm:p-8">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-tint-sky">
          <Check aria-hidden className="size-6" />
        </span>
        <h2 className="mt-4 text-2xl">Thank you, {done}</h2>
        <p className="mt-2 text-lg">
          Your request has reached our team. We will review it and contact you by {CONTACT_METHODS.find((c) => c[0] === f.contactMethod)?.[1].toLowerCase()}. If
          it needs a custom price, we will email a quote to {f.email} for you to accept or decline. Nothing is booked or charged until you accept.
        </p>
      </div>
    )
  }

  const scheduled = !!f.arrangement && isScheduled(f.arrangement)
  const group = "scroll-mt-24 outline-none"

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-10 rounded-[20px] bg-surface p-6 sm:p-8">
      <Step n={1} id="cc-h-who" title="Who is the care for?">
        <div id="cc-recipient" tabIndex={-1} className={group}>
          <Chips type="radio" name="recipient" legend="The care is for" options={RECIPIENTS} value={f.recipient ? [f.recipient] : []} onChange={([v]) => set("recipient", v)} error={errors.recipient} />
        </div>
        <FieldRow>
          <Field aligned id="cc-ageBand" label="Their age group" error={errors.ageBand}>
            {(a) => <Dropdown {...a} value={f.ageBand} onChange={(v) => set("ageBand", v)} options={AGE_BANDS.map((b) => ({ value: b, label: AGE_BAND_LABEL[b] }))} />}
          </Field>
          <Field aligned id="cc-location" label="Where they live" hint="Town and area, for example Wuse, Abuja" error={errors.location}>
            {(a) => <Input {...a} maxLength={120} value={f.location} onChange={(e) => set("location", e.target.value)} />}
          </Field>
        </FieldRow>
      </Step>

      <Step n={2} id="cc-h-help" title="What help do they need?">
        <div id="cc-services" tabIndex={-1} className={group}>
          <Chips
            type="checkbox"
            name="services"
            legend="Choose everything that applies"
            hint="One caregiver can often combine these. We will tell you if it needs more than one."
            options={offer.services.map((s) => [s.code, s.name] as const)}
            value={f.services}
            onChange={(v) => set("services", v)}
            error={errors.services}
          />
        </div>
        <Field id="cc-careNeeds" label="Tell us about the help they need" hint="Daily routine, tasks, mobility, health conditions to be aware of. We provide non-medical care only." error={errors.careNeeds}>
          {(a) => <Textarea {...a} rows={5} maxLength={2000} value={f.careNeeds} onChange={(e) => set("careNeeds", e.target.value)} />}
        </Field>
      </Step>

      <Step n={3} id="cc-h-when" title="When and how">
        <div id="cc-arrangement" tabIndex={-1} className={group}>
          <RadioGroup name="arrangement" legend="Kind of arrangement" options={ARRANGEMENTS} value={f.arrangement} onChange={(v) => set("arrangement", v)} error={errors.arrangement} columns />
        </div>
        {f.arrangement && !scheduled && (
          <p className="rounded-xl bg-mist p-4">Our team works out the shifts, rest time and number of caregivers with you. Tell us anything you already know below.</p>
        )}
        <div id="cc-weekdays" tabIndex={-1} className={group}>
          <Chips
            type="checkbox"
            name="weekdays"
            legend={scheduled ? "Which days?" : "Which days? (optional)"}
            options={WEEKDAYS.map((d) => [String(d.value), d.label.slice(0, 3), d.label] as const)}
            value={f.weekdays.map(String)}
            onChange={(v) => set("weekdays", v.map(Number))}
            error={errors.weekdays}
          />
        </div>
        {scheduled && (
          <FieldRow>
            <Field aligned id="cc-startTime" label="Start time" hint="Local time in Nigeria" error={errors.startTime}>
              {(a) => <Dropdown {...a} value={f.startTime} onChange={(v) => set("startTime", v)} options={TIMES} />}
            </Field>
            <Field aligned id="cc-hoursPerDay" label="Hours each day" hint="12 is usual for a night" error={errors.hoursPerDay}>
              {(a) => <Dropdown {...a} value={f.hoursPerDay} onChange={(v) => set("hoursPerDay", v)} options={HOURS} />}
            </Field>
          </FieldRow>
        )}
        <div id="cc-duration" tabIndex={-1} className={group}>
          <Chips type="radio" name="duration" legend="For how long?" options={DURATIONS} value={f.duration ? [f.duration] : []} onChange={([v]) => set("duration", v)} error={errors.duration} />
        </div>
        <Field id="cc-startOn" label="When would you like it to start? (optional)" error={errors.startOn}>
          {(a) => <DatePicker {...a} value={f.startOn} min={today} max={addDays(today, 365)} onChange={(v) => set("startOn", v)} placeholder="Not sure yet" />}
        </Field>
        {fit && fitName && (
          <div role="status" className="rounded-xl bg-tint-sky p-5">
            <p className="font-bold">This fits our standard {fitName} plans{fitFrom ? `, from ${formatNaira(fitFrom.priceKobo)} ${PACKAGE_PER[fitFrom.kind]}` : ""}.</p>
            <p className="mt-1">You can book it now and see the full price straight away, or carry on and send it to us.</p>
            <Link href={`/book?service=${fit}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-bold underline underline-offset-4">
              Book {fitName}
              <ArrowRight aria-hidden className="size-5" />
            </Link>
          </div>
        )}
      </Step>

      <Step n={4} id="cc-h-caregiver" title="Your caregiver">
        <Chips type="radio" name="caregiverGender" legend="Do you prefer a female or male caregiver?" options={GENDERS} value={[f.caregiverGender]} onChange={([v]) => set("caregiverGender", v)} />
        <div id="cc-languages" tabIndex={-1} className={group}>
          <Chips type="checkbox" name="languages" legend="Languages spoken at home (optional)" options={LANGUAGES.map((l) => [l, l] as const)} value={langs} onChange={(v) => setLanguages(v, langOther)} error={errors.languages} />
          <div className="mt-3 max-w-md">
            <Field id="cc-languages-other" label="Another language (optional)">
              {(a) => <Input {...a} maxLength={60} value={langOther} onChange={(e) => setLanguages(langs, e.target.value)} />}
            </Field>
          </div>
        </div>
        <div id="cc-experience" tabIndex={-1} className={group}>
          <Chips
            type="checkbox"
            name="experience"
            legend="Experience you would like them to have (optional)"
            options={EXPERIENCE.map((x) => [x, x] as const)}
            value={exp}
            onChange={(v) => setExperience(v, expMore)}
            error={errors.experience}
          />
          <div className="mt-3">
            <Field id="cc-experience-more" label="Other experience or training (optional)" hint="For example, a first aid certificate">
              {(a) => <Input {...a} maxLength={300} value={expMore} onChange={(e) => setExperience(exp, e.target.value)} />}
            </Field>
          </div>
        </div>
        <fieldset id="cc-budget" tabIndex={-1} className={group}>
          <legend className="mb-1 font-bold">Your budget, if you have one (optional)</legend>
          <div className="mt-2 grid max-w-md grid-cols-[minmax(0,1fr)_9rem] gap-2">
            <div className="relative">
              <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground">
                ₦
              </span>
              <Input aria-label="Amount in naira" inputMode="numeric" className="pl-8" maxLength={13} value={budgetAmount} onChange={(e) => setBudget(e.target.value, budgetPer)} />
            </div>
            <Dropdown id="cc-budget-per" aria-label="How often" value={budgetPer} onChange={(v) => setBudget(budgetAmount, v)} options={PER} />
          </div>
          {errors.budget && <p className="mt-1.5 text-base font-bold text-destructive">{errors.budget}</p>}
        </fieldset>
        <Field id="cc-other" label="Anything else we should know? (optional)" hint="Pets in the home, stairs, a hospital name, transport" error={errors.other}>
          {(a) => <Textarea {...a} rows={3} maxLength={1000} value={f.other} onChange={(e) => set("other", e.target.value)} />}
        </Field>
      </Step>

      <Step n={5} id="cc-h-you" title="Your details">
        <Field id="cc-fullName" label="Full name" error={errors.fullName}>
          {(a) => <Input {...a} autoComplete="name" maxLength={120} value={f.fullName} onChange={(e) => set("fullName", e.target.value)} />}
        </Field>
        <FieldRow>
          <Field float="fixed" aligned id="cc-phone" label="Phone number" error={errors.phone}>
            {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
          </Field>
          <Field aligned id="cc-email" label="Email address" hint="Your quote is sent here" error={errors.email}>
            {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
          </Field>
        </FieldRow>
        <Chips type="radio" name="contactMethod" legend="How should we contact you?" options={CONTACT_METHODS} value={[f.contactMethod]} onChange={([v]) => set("contactMethod", v)} />
        <CheckboxRow id="cc-abroad" checked={f.abroad} onChange={(e) => set("abroad", e.target.checked)} label="I live outside Nigeria" />
      </Step>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <div className="border-t border-line pt-8">
        <CheckboxRow
          id="cc-consent"
          checked={f.consent}
          onChange={(e) => set("consent", e.target.checked)}
          label="I understand this is a request. Nothing is booked or charged until I accept a quote."
          description={
            <>
              We use your details only to respond to your request. Read our{" "}
              <a href="/privacy" className="underline underline-offset-2">
                privacy notice
              </a>
              .
            </>
          }
        />
        {errors.consent && <p className="font-bold text-destructive">{errors.consent}</p>}
      </div>
      {message && (
        <p role="alert" className="font-bold text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="full" loading={pending}>
        Send my request
      </Button>
    </form>
  )
}

/** A numbered part of the form, set off from the one before it by a rule. */
function Step({ n, id, title, children }: { n: number; id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-6 border-line [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-8" aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-3 text-2xl">
        <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-tint-sky text-lg font-bold">
          {n}
        </span>
        <span>
          <span className="sr-only">Step {n}: </span>
          {title}
        </span>
      </h2>
      {children}
    </section>
  )
}
