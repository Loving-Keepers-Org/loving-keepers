"use client"

import { useState, useTransition } from "react"
import { Check } from "lucide-react"
import { joinCareWaitlist } from "@/app/(book)/book/waitlist-actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { areaLabel, type AreaOption } from "@/lib/area-options"
import { careWaitlistSchema } from "@/lib/validation/care-waitlist"

type Form = { fullName: string; email: string; phone: string; consent: boolean; website: string }

/**
 * For families in an LGA we don't cover yet: they leave their details and we email them when it
 * opens (it opens by itself once enough checked caregivers live there). They show on /admin/areas.
 */
export function AreaWaitlist({ serviceCode, area, onClose }: { serviceCode: string; area: AreaOption; onClose: () => void }) {
  const [f, setF] = useState<Form>({ fullName: "", email: "", phone: "", consent: false, website: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, start] = useTransition()

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    const input = { ...f, serviceCode, areaId: area.id, lat: null, lng: null }
    const parsed = careWaitlistSchema.safeParse(input)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      document.getElementById(`aw-${Object.keys(next)[0]}`)?.focus()
      return
    }
    start(async () => {
      const res = await joinCareWaitlist(parsed.data)
      if (res.ok) setDone(true)
      else {
        setErrors(res.fieldErrors ?? {})
        setMessage(res.message ?? null)
      }
    })
  }

  if (done) {
    return (
      <div role="status" className="flex gap-3 rounded-xl bg-mist p-5">
        <Check aria-hidden className="mt-1 size-5 shrink-0" />
        <p>
          Thank you. We will email {f.email} as soon as we can arrange care in {areaLabel(area)}. We open an area once enough checked
          caregivers live there.
        </p>
      </div>
    )
  }

  return (
    <form noValidate onSubmit={submit} className="relative flex flex-col gap-4 rounded-xl bg-mist p-5" aria-labelledby="aw-heading">
      <div>
        <h3 id="aw-heading" className="text-lg font-bold">
          Tell me when you open in {area.name}
        </h3>
        <p className="mt-1 text-base text-muted-foreground">
          Leave your details and we will email you as soon as we can arrange care in {areaLabel(area)}.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <Field id="aw-fullName" label="Your name" error={errors.fullName}>
          {(a) => <Input {...a} autoComplete="name" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} />}
        </Field>
        <Field id="aw-email" label="Email address" error={errors.email}>
          {(a) => <Input {...a} type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />}
        </Field>
        <Field float="fixed" id="aw-phone" label="Phone number (optional)" error={errors.phone}>
          {(a) => <PhoneField {...a} value={f.phone} onChange={(v) => set("phone", v)} />}
        </Field>
      </div>

      {/* Hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} />
        </label>
      </div>

      <div>
        <CheckboxRow
          id="aw-consent"
          checked={f.consent}
          onChange={(e) => set("consent", e.target.checked)}
          label={`Email me when Loving Keepers can arrange care in ${area.name}.`}
          description={
            <>
              We use your details only for this. Read our{" "}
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
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          Let me know
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
