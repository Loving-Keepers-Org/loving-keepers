"use client"

import { useState, useTransition } from "react"
import { Check } from "lucide-react"
import { sendContact } from "@/app/(site)/contact/actions"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { guestToken } from "@/lib/support/shared"
import { CONTACT_REASONS, contactSchema, type ContactReason } from "@/lib/validation/contact"

type Form = { fullName: string; email: string; phone: string; location: string; reason: ContactReason | ""; message: string; website: string }

const EMPTY: Form = { fullName: "", email: "", phone: "", location: "", reason: "", message: "", website: "" }

const REASON_OPTIONS = (Object.keys(CONTACT_REASONS) as ContactReason[]).map((k) => ({ value: k, label: CONTACT_REASONS[k].label }))

export function ContactForm({ initialReason }: { initialReason?: ContactReason }) {
  const [f, setF] = useState<Form>({ ...EMPTY, reason: initialReason ?? "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))
  }
  const err = (k: string) => errors[k]

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    const parsed = contactSchema.safeParse({ ...f, guestToken: guestToken() })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      document.getElementById(`ct-${Object.keys(next)[0]}`)?.focus()
      return
    }
    start(async () => {
      const res = await sendContact(parsed.data)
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
          Your message has reached our team. We will review it and reply by email to {f.email}.
        </p>
      </div>
    )
  }

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-5 rounded-[20px] bg-surface p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field id="ct-fullName" label="Full name" error={err("fullName")}>
          {(a) => <Input {...a} autoComplete="name" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} />}
        </Field>
        <Field id="ct-email" label="Email address" error={err("email")}>
          {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field float="fixed" id="ct-phone" label="Phone number (optional)" error={err("phone")}>
          {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
        </Field>
        <Field id="ct-location" label="Location (optional)" hint="City or area" error={err("location")}>
          {(a) => <Input {...a} autoComplete="address-level2" value={f.location} onChange={(e) => set("location", e.target.value)} />}
        </Field>
      </div>
      <Field id="ct-reason" label="Reason for contact" error={err("reason")}>
        {(a) => <Dropdown {...a} value={f.reason} onChange={(v) => set("reason", v as ContactReason)} placeholder="Choose" options={REASON_OPTIONS} />}
      </Field>
      <Field id="ct-message" label="Message" error={err("message")}>
        {(a) => <Textarea {...a} rows={5} maxLength={3000} value={f.message} onChange={(e) => set("message", e.target.value)} />}
      </Field>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <p className="text-base text-muted-foreground">
        We use your details only to reply to you. Read our{" "}
        <a href="/privacy" className="underline underline-offset-2">
          privacy notice
        </a>
        .
      </p>
      {message && (
        <p role="alert" className="font-bold text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="full" loading={pending}>
        Send message
      </Button>
    </form>
  )
}
