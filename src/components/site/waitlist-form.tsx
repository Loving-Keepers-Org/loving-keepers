"use client"

import { useEffect, useState, useTransition } from "react"
import { Check, MessageCircle } from "lucide-react"
import { cn } from "cn"
import { joinWaitlist, type JoinResult } from "@/app/(landing)/join/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { NIGERIAN_STATES, type NigerianState } from "@/lib/nigeria"
import { LGAS_BY_STATE } from "@/lib/nigeria-lgas"
import { RadioGroup } from "@/components/shift/choice"
import { AVAILABILITY, CERTIFICATES, CERT_ANSWERS, EXPERIENCE, waitlistSchema, type CertAnswer, type WaitlistInput } from "@/lib/validation/waitlist"

type Form = Omit<WaitlistInput, "consent" | "experience" | "state" | "caregiverCertificate" | "blsCertificate" | "policeCertificate"> & {
  consent: boolean
  experience: string
  state: string
  caregiverCertificate: CertAnswer | null
  blsCertificate: CertAnswer | null
  policeCertificate: CertAnswer | null
}

const EMPTY: Form = {
  fullName: "",
  phone: "",
  whatsapp: true,
  email: "",
  state: "",
  area: "",
  services: [],
  experience: "",
  availability: [],
  caregiverCertificate: null,
  blsCertificate: null,
  policeCertificate: null,
  note: "",
  consent: false,
  website: "",
}

const CHIP =
  "relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-surface px-4 font-semibold ring-1 ring-line select-none hover:ring-foreground/40 has-checked:bg-accent has-checked:text-white has-checked:ring-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"

export function WaitlistForm({ services }: { services: { code: string; name: string }[] }) {
  const [f, setF] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState<Extract<JoinResult, { ok: true }> | null>(null)
  const [source, setSource] = useState<string | undefined>()
  const [pending, start] = useTransition()

  // Where they came from (?ref=whatsapp, ?utm_source=flyer), to see which campaigns work.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setSource(q.get("ref") ?? q.get("utm_source") ?? undefined)
  }, [])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))
  }
  const toggle = (key: "services" | "availability", value: string) =>
    set(key, (f[key] as string[]).includes(value) ? (f[key] as string[]).filter((x) => x !== value) : [...(f[key] as string[]), value])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    const parsed = waitlistSchema.safeParse({ ...f, source })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      const first = Object.keys(next)[0]
      document.getElementById(`wl-${first}`)?.focus()
      return
    }
    start(async () => {
      const res = await joinWaitlist(parsed.data)
      if (res.ok) {
        setDone(res)
        document.getElementById("form")?.scrollIntoView({ behavior: "smooth", block: "start" })
      } else {
        setErrors(res.fieldErrors ?? {})
        setMessage(res.message ?? null)
      }
    })
  }

  if (done) return <Thanks name={done.firstName} again={done.again} />

  const err = (k: string) => errors[k]
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl sm:text-3xl">Join the waitlist</h2>
        <p className="mt-1 text-muted-foreground">Free, and takes about two minutes.</p>
      </div>

      <Field id="wl-fullName" label="Full name" error={err("fullName")}>
        {(a) => <Input {...a} autoComplete="name" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} />}
      </Field>

      <Field float="fixed" id="wl-phone" label="Mobile number" error={err("phone")}>
        {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
      </Field>
      <CheckboxRow className="-mt-3" label="I use WhatsApp on this number" checked={f.whatsapp} onChange={(e) => set("whatsapp", e.target.checked)} />

      <Field id="wl-email" label="Email (optional)" error={err("email")}>
        {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2 [&>*]:min-w-0">
        <Field id="wl-state" label="State" error={err("state")}>
          {(a) => (
            <Dropdown
              {...a}
              value={f.state}
              onChange={(v) => {
                set("state", v)
                if (v !== f.state) set("area", "")
              }}
              options={NIGERIAN_STATES.map((s) => ({ value: s, label: s }))}
            />
          )}
        </Field>
        <Field id="wl-area" label="Local government area" hint={f.state ? undefined : "Choose the state first."} error={err("area")}>
          {(a) => (
            <Dropdown
              {...a}
              value={f.area}
              onChange={(v) => set("area", v)}
              options={(LGAS_BY_STATE[f.state as NigerianState] ?? []).map((l) => ({ value: l, label: l }))}
            />
          )}
        </Field>
      </div>

      {services.length > 0 && (
        <fieldset className="min-w-0" aria-describedby={err("services") ? "wl-services-error" : undefined}>
          <legend className="font-bold">Care you can give</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {services.map((s, i) => (
              <label key={s.code} className={CHIP}>
                <input
                  id={i === 0 ? "wl-services" : undefined}
                  type="checkbox"
                  className="sr-only"
                  checked={f.services.includes(s.code)}
                  onChange={() => toggle("services", s.code)}
                />
                {f.services.includes(s.code) && <Check aria-hidden className="size-4" strokeWidth={3} />}
                {s.name}
              </label>
            ))}
          </div>
          {err("services") && (
            <p id="wl-services-error" className="mt-1.5 font-bold text-destructive">
              {err("services")}
            </p>
          )}
        </fieldset>
      )}

      <Field id="wl-experience" label="Experience as a caregiver, nanny or similar" error={err("experience")}>
        {(a) => (
          <Dropdown
            {...a}
            value={f.experience}
            onChange={(v) => set("experience", v)}
            placeholder="Choose"
            options={Object.entries(EXPERIENCE).map(([value, label]) => ({ value, label }))}
          />
        )}
      </Field>

      <section className="flex flex-col gap-4" aria-labelledby="wl-certs-title">
        <div>
          <h3 id="wl-certs-title" className="text-xl">
            Your certificates
          </h3>
          <p className="mt-1 text-muted-foreground">We ask so we know who is ready to start. You can still join the waitlist if you don&apos;t have them yet.</p>
        </div>
        {CERTIFICATES.map((c) => (
          <div key={c.key} id={`wl-${c.key}`} tabIndex={-1} className="scroll-mt-24 outline-none">
            <RadioGroup name={c.key} legend={c.label} hint={c.hint} options={CERT_ANSWERS} value={f[c.key]} onChange={(v) => set(c.key, v)} error={err(c.key)} />
            {c.key === "policeCertificate" && f.policeCertificate === "willing" && (
              <p className="mt-2 rounded-xl bg-mist p-4 text-base">
                Apply on the Nigeria Police Force&apos;s official portal,{" "}
                <a href="https://possap.gov.ng" target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-2">
                  POSSAP
                </a>
                : choose &ldquo;Request a Service&rdquo;, then &ldquo;Individual&rdquo;, then &ldquo;Police Character Certificate&rdquo;. Only pay on the official portal,
                never through an agent.
              </p>
            )}
          </div>
        ))}
      </section>

      <fieldset className="min-w-0" aria-describedby={err("availability") ? "wl-availability-error" : undefined}>
        <legend className="font-bold">When you can work</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(AVAILABILITY).map(([value, label], i) => (
            <label key={value} className={CHIP}>
              <input
                id={i === 0 ? "wl-availability" : undefined}
                type="checkbox"
                className="sr-only"
                checked={f.availability.includes(value as keyof typeof AVAILABILITY)}
                onChange={() => toggle("availability", value)}
              />
              {f.availability.includes(value as keyof typeof AVAILABILITY) && <Check aria-hidden className="size-4" strokeWidth={3} />}
              {label}
            </label>
          ))}
        </div>
        {err("availability") && (
          <p id="wl-availability-error" className="mt-1.5 font-bold text-destructive">
            {err("availability")}
          </p>
        )}
      </fieldset>

      <details className="group">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-bold underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          Add anything else (optional)
        </summary>
        <Field id="wl-note" label="Anything we should know" error={err("note")}>
          {(a) => (
            <Textarea
              {...a}
              rows={3}
              maxLength={1000}
              placeholder="Languages you speak, other training, the age groups you prefer"
              value={f.note}
              onChange={(e) => set("note", e.target.value)}
            />
          )}
        </Field>
      </details>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <div>
        <CheckboxRow
          id="wl-consent"
          checked={f.consent}
          onChange={(e) => set("consent", e.target.checked)}
          aria-invalid={!!err("consent") || undefined}
          aria-describedby={err("consent") ? "wl-consent-error" : undefined}
          label={
            <>
              Loving Keepers may contact me about caregiver work by phone, SMS, WhatsApp or email. I have read the{" "}
              <a href="/privacy" target="_blank" className="underline underline-offset-2">
                privacy notice
              </a>
              .
            </>
          }
        />
        {err("consent") && (
          <p id="wl-consent-error" className="px-2 font-bold text-destructive">
            {err("consent")}
          </p>
        )}
      </div>

      {message && (
        <p role="alert" className="font-bold text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="full" loading={pending}>
        Join the waitlist
      </Button>
      <p className="-mt-2 text-center text-base text-muted-foreground">We never charge caregivers to join or apply.</p>
    </form>
  )
}

function Thanks({ name, again }: { name: string; again: boolean }) {
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/join?ref=share`
  const text = `I just joined the Loving Keepers caregiver waitlist. If you're a caregiver, nanny or carer, you can join too: ${link}`
  return (
    <div role="status" className="flex flex-col items-start gap-4 py-4">
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
        <Check aria-hidden className="size-7 text-accent" strokeWidth={3} />
      </span>
      <h2 className="text-3xl">{again ? `Thanks, ${name}. We've updated your details.` : `You're on the list, ${name}!`}</h2>
      <p className="text-lg text-muted-foreground">
        When we open applications in your area, our team will contact you with the next steps. We never ask caregivers to pay
        anything.
      </p>
      <div className="mt-2 w-full rounded-2xl bg-mist p-5">
        <p className="font-bold">Know another great caregiver?</p>
        <p className="mt-1 text-muted-foreground">Share the waitlist with them.</p>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={cn("mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#1f7a4d] px-6 text-lg font-bold text-white hover:bg-[#186640]")}
        >
          <MessageCircle aria-hidden className="size-5" />
          Share on WhatsApp
        </a>
      </div>
      <a href="/for-caregivers" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
        Read about working with us
      </a>
    </div>
  )
}
