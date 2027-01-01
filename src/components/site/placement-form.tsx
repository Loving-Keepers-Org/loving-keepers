"use client"

import { useState, useTransition } from "react"
import { Check } from "lucide-react"
import { sendPlacementEnquiry } from "@/app/(site)/custom-placement/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { guestToken } from "@/lib/support/shared"
import { ARRANGEMENTS, placementSchema, type Arrangement } from "@/lib/validation/placement"

type Form = {
  fullName: string
  phone: string
  email: string
  familyLocation: string
  assignmentLocation: string
  caregiverType: string
  careNeeds: string
  arrangements: Arrangement[]
  relocation: string
  schedule: string
  startDate: string
  training: string
  accommodation: string
  salary: string
  caregivers: string
  other: string
  consent: boolean
  website: string
}

const EMPTY: Form = {
  fullName: "",
  phone: "",
  email: "",
  familyLocation: "",
  assignmentLocation: "",
  caregiverType: "",
  careNeeds: "",
  arrangements: [],
  relocation: "",
  schedule: "",
  startDate: "",
  training: "",
  accommodation: "",
  salary: "",
  caregivers: "1",
  other: "",
  consent: false,
  website: "",
}

const RELOCATION_OPTIONS = [
  { value: "no", label: "No" },
  { value: "yes", label: "Yes" },
  { value: "not_sure", label: "Not sure yet" },
]

export function PlacementForm() {
  const [f, setF] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))
  }
  const err = (k: string) => errors[k]
  const toggle = (a: Arrangement, on: boolean) => set("arrangements", on ? [...f.arrangements, a] : f.arrangements.filter((x) => x !== a))

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    const parsed = placementSchema.safeParse({ ...f, guestToken: guestToken() })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      document.getElementById(`pl-${Object.keys(next)[0]}`)?.focus()
      return
    }
    start(async () => {
      const res = await sendPlacementEnquiry(parsed.data)
      if (res.ok) setDone(res.firstName)
      else {
        setErrors(res.fieldErrors ?? {})
        setMessage(res.message ?? null)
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
          Your enquiry has reached our team. It does not confirm a placement. We will review your requirements and contact
          you at {f.email} about the next steps.
        </p>
      </div>
    )
  }

  const text = (key: keyof Form, label: string, hint?: string, autoComplete?: string) => (
    <Field id={`pl-${key}`} label={label} hint={hint} error={err(key)}>
      {(a) => <Input {...a} autoComplete={autoComplete} value={f[key] as string} onChange={(e) => set(key, e.target.value as never)} />}
    </Field>
  )

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-5 rounded-[20px] bg-surface p-6 sm:p-8">
      <h2 className="text-2xl">Custom placement enquiry</h2>
      {text("fullName", "Full name", undefined, "name")}
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field float="fixed" id="pl-phone" label="Phone number" error={err("phone")}>
          {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
        </Field>
        <Field id="pl-email" label="Email address" error={err("email")}>
          {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        {text("familyLocation", "Family location", "City or area")}
        {text("assignmentLocation", "Assignment location", "Where the caregiver will work")}
      </div>
      {text("caregiverType", "Type of caregiver required", "For example, a live-in carer for an older parent, or a nanny")}
      <Field id="pl-careNeeds" label="Care needs and expected duties" error={err("careNeeds")}>
        {(a) => <Textarea {...a} rows={4} maxLength={2000} value={f.careNeeds} onChange={(e) => set("careNeeds", e.target.value)} />}
      </Field>

      <fieldset className="flex flex-col gap-1" aria-describedby={err("arrangements") ? "pl-arrangements-error" : undefined}>
        <legend className="mb-1 font-bold">Arrangement you prefer</legend>
        {(Object.keys(ARRANGEMENTS) as Arrangement[]).map((a, i) => (
          <CheckboxRow
            key={a}
            id={i === 0 ? "pl-arrangements" : undefined}
            label={ARRANGEMENTS[a]}
            checked={f.arrangements.includes(a)}
            onChange={(e) => toggle(a, e.target.checked)}
          />
        ))}
        {err("arrangements") && (
          <p id="pl-arrangements-error" className="font-bold text-destructive">
            {err("arrangements")}
          </p>
        )}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field id="pl-relocation" label="Is relocation required?" error={err("relocation")}>
          {(a) => <Dropdown {...a} value={f.relocation} onChange={(v) => set("relocation", v)} placeholder="Choose" options={RELOCATION_OPTIONS} />}
        </Field>
        {text("startDate", "Expected start date", "A date, or roughly when")}
      </div>
      <Field id="pl-schedule" label="Working hours, schedule and rest days" error={err("schedule")}>
        {(a) => <Textarea {...a} rows={3} maxLength={500} value={f.schedule} onChange={(e) => set("schedule", e.target.value)} />}
      </Field>
      {text("training", "Required training or experience (optional)")}
      {text("accommodation", "Accommodation arrangements (optional)", "If the caregiver will live in")}
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        {text("salary", "Expected salary range (optional)", "If known")}
        <Field id="pl-caregivers" label="Number of caregivers required" hint="For more than 10, tell us below." error={err("caregivers")}>
          {(a) => <Dropdown {...a} value={f.caregivers} onChange={(v) => set("caregivers", v)} options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />}
        </Field>
      </div>
      <Field id="pl-other" label="Any other important requirements (optional)" error={err("other")}>
        {(a) => <Textarea {...a} rows={3} maxLength={1000} value={f.other} onChange={(e) => set("other", e.target.value)} />}
      </Field>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <div>
        <CheckboxRow
          id="pl-consent"
          checked={f.consent}
          onChange={(e) => set("consent", e.target.checked)}
          label="I understand that this is an enquiry and does not confirm a placement."
          description={
            <>
              We use your details only to respond to your enquiry. Read our{" "}
              <a href="/privacy" className="underline underline-offset-2">
                privacy notice
              </a>
              .
            </>
          }
        />
        {err("consent") && <p className="font-bold text-destructive">{err("consent")}</p>}
      </div>
      {message && (
        <p role="alert" className="font-bold text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="full" loading={pending}>
        Submit placement enquiry
      </Button>
    </form>
  )
}
