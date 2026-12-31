"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { sendCustomCareRequest } from "@/app/(site)/build-your-care/actions"
import { CheckGroup, RadioGroup } from "@/components/shift/choice"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { DatePicker, Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { formatNaira } from "@/lib/money"
import { PACKAGE_PER } from "@/lib/packages"
import { guestToken } from "@/lib/support/shared"
import { AGE_BANDS, AGE_BAND_LABEL } from "@/lib/validation/caregiver"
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
          Your request has reached our team. A coordinator will review it and contact you by {CONTACT_METHODS.find((c) => c[0] === f.contactMethod)?.[1].toLowerCase()}. If
          it needs a custom price, we will email a quote to {f.email} for you to accept or decline. Nothing is booked or charged until you accept.
        </p>
      </div>
    )
  }

  const scheduled = !!f.arrangement && isScheduled(f.arrangement)
  const group = "scroll-mt-24 outline-none"

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-8 rounded-[20px] bg-surface p-6 sm:p-8">
      <section className="flex flex-col gap-5" aria-labelledby="cc-h-who">
        <h2 id="cc-h-who" className="text-2xl">
          1. Who is the care for?
        </h2>
        <div id="cc-recipient" tabIndex={-1} className={group}>
          <RadioGroup name="recipient" legend="The care is for" options={RECIPIENTS} value={f.recipient} onChange={(v) => set("recipient", v)} error={errors.recipient} columns />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
          <Field id="cc-ageBand" label="Their age group" error={errors.ageBand}>
            {(a) => <Dropdown {...a} value={f.ageBand} onChange={(v) => set("ageBand", v)} options={AGE_BANDS.map((b) => ({ value: b, label: AGE_BAND_LABEL[b] }))} />}
          </Field>
          <Field id="cc-location" label="Where they live" hint="Town and area, for example Wuse, Abuja" error={errors.location}>
            {(a) => <Input {...a} maxLength={120} value={f.location} onChange={(e) => set("location", e.target.value)} />}
          </Field>
        </div>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="cc-h-help">
        <h2 id="cc-h-help" className="text-2xl">
          2. What help do they need?
        </h2>
        <div id="cc-services" tabIndex={-1} className={group}>
          <CheckGroup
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
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="cc-h-when">
        <h2 id="cc-h-when" className="text-2xl">
          3. When and how
        </h2>
        <div id="cc-arrangement" tabIndex={-1} className={group}>
          <RadioGroup name="arrangement" legend="Kind of arrangement" options={ARRANGEMENTS} value={f.arrangement} onChange={(v) => set("arrangement", v)} error={errors.arrangement} />
        </div>
        {f.arrangement && !scheduled && (
          <p className="rounded-xl bg-mist p-4">A coordinator works out the shifts, rest time and number of caregivers with you. Tell us anything you already know below.</p>
        )}
        <div id="cc-weekdays" tabIndex={-1} className={group}>
          <CheckGroup
            name="weekdays"
            legend={scheduled ? "Which days?" : "Which days? (optional)"}
            options={WEEKDAYS.map((d) => [String(d.value), d.label] as const)}
            value={f.weekdays.map(String)}
            onChange={(v) => set("weekdays", v.map(Number))}
            error={errors.weekdays}
          />
        </div>
        {scheduled && (
          <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
            <Field id="cc-startTime" label="Start time" hint="Local time in Nigeria" error={errors.startTime}>
              {(a) => <Dropdown {...a} value={f.startTime} onChange={(v) => set("startTime", v)} options={TIMES} />}
            </Field>
            <Field id="cc-hoursPerDay" label="Hours each day" hint="For example 8, or 12 for a night" error={errors.hoursPerDay}>
              {(a) => <Input {...a} inputMode="decimal" maxLength={4} value={f.hoursPerDay} onChange={(e) => set("hoursPerDay", e.target.value)} />}
            </Field>
          </div>
        )}
        <div id="cc-duration" tabIndex={-1} className={group}>
          <RadioGroup name="duration" legend="For how long?" options={DURATIONS} value={f.duration} onChange={(v) => set("duration", v)} error={errors.duration} columns />
        </div>
        <Field id="cc-startOn" label="When would you like it to start? (optional)" error={errors.startOn}>
          {(a) => <DatePicker {...a} value={f.startOn} min={today} max={addDays(today, 365)} onChange={(v) => set("startOn", v)} placeholder="Not sure yet" />}
        </Field>
      </section>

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

      <section className="flex flex-col gap-5" aria-labelledby="cc-h-caregiver">
        <h2 id="cc-h-caregiver" className="text-2xl">
          4. Your caregiver
        </h2>
        <RadioGroup name="caregiverGender" legend="Do you prefer a female or male caregiver?" options={GENDERS} value={f.caregiverGender} onChange={(v) => set("caregiverGender", v)} columns />
        <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
          <Field id="cc-languages" label="Languages spoken at home (optional)" hint="For example English and Yoruba" error={errors.languages}>
            {(a) => <Input {...a} maxLength={200} value={f.languages} onChange={(e) => set("languages", e.target.value)} />}
          </Field>
          <Field id="cc-budget" label="Your budget, if you have one (optional)" hint="A month, a week or a day" error={errors.budget}>
            {(a) => <Input {...a} maxLength={120} value={f.budget} onChange={(e) => set("budget", e.target.value)} />}
          </Field>
        </div>
        <Field id="cc-experience" label="Experience or training you would like them to have (optional)" hint="For example dementia experience, or caring for a child with autism" error={errors.experience}>
          {(a) => <Input {...a} maxLength={500} value={f.experience} onChange={(e) => set("experience", e.target.value)} />}
        </Field>
        <Field id="cc-other" label="Anything else we should know? (optional)" hint="Pets in the home, stairs, a hospital name, transport" error={errors.other}>
          {(a) => <Textarea {...a} rows={3} maxLength={1000} value={f.other} onChange={(e) => set("other", e.target.value)} />}
        </Field>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="cc-h-you">
        <h2 id="cc-h-you" className="text-2xl">
          5. Your details
        </h2>
        <Field id="cc-fullName" label="Full name" error={errors.fullName}>
          {(a) => <Input {...a} autoComplete="name" maxLength={120} value={f.fullName} onChange={(e) => set("fullName", e.target.value)} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
          <Field id="cc-phone" label="Phone number" error={errors.phone}>
            {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
          </Field>
          <Field id="cc-email" label="Email address" hint="Your quote is sent here" error={errors.email}>
            {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
          </Field>
        </div>
        <RadioGroup name="contactMethod" legend="How should we contact you?" options={CONTACT_METHODS} value={f.contactMethod} onChange={(v) => set("contactMethod", v)} columns />
        <CheckboxRow id="cc-abroad" checked={f.abroad} onChange={(e) => set("abroad", e.target.checked)} label="I live outside Nigeria" />
      </section>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <div>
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
