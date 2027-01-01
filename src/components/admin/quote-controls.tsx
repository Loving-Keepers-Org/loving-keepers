"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { deleteDraft, saveQuote, sendQuote, withdrawQuote } from "@/app/admin/quotes/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { DatePicker, Dropdown, TimePicker } from "@/components/ui/pickers"
import { applyBps, formatNaira, nairaToKobo } from "@/lib/money"
import { WEEKDAY_LONG, WEEKDAY_SHORT, addDays, lagosToday, quoteCareDays, quoteProblems, type QuoteInput } from "@/lib/validation/quote"
import type { ActionResult } from "@/lib/validation/auth"

type Msg = { tone: "error" | "info"; text: string } | null

/** The draft form, for a new quote (id null) or a saved draft. Saving keeps it a draft; sending is separate. */
export function QuoteForm({
  id,
  initial,
  services,
  familyFeeBps,
}: {
  id: string | null
  initial: QuoteInput
  services: { code: string; name: string }[]
  familyFeeBps: number
}) {
  const router = useRouter()
  const [v, setV] = useState<QuoteInput>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()
  const set = <K extends keyof QuoteInput>(k: K, value: QuoteInput[K]) => setV((cur) => ({ ...cur, [k]: value }))

  const today = lagosToday()
  const oneDay = v.startDate !== "" && v.startDate === v.endDate
  const days = quoteCareDays(v.startDate, v.endDate, oneDay ? [0, 1, 2, 3, 4, 5, 6] : v.weekdays).length
  const price = nairaToKobo(v.price)
  const commission = Number(v.commissionPercent)
  const commissionOk = /^\d{1,2}(\.\d{1,2})?$/.test(v.commissionPercent.trim()) && commission <= 50

  function save() {
    const problems = quoteProblems(v)
    setErrors(problems)
    setMessage(null)
    if (Object.keys(problems).length) {
      setMessage({ tone: "error", text: "Check the fields marked below." })
      return
    }
    start(async () => {
      const res = await saveQuote(id, v)
      setErrors(res.fieldErrors ?? {})
      setMessage({ tone: res.ok ? "info" : "error", text: res.message ?? (res.ok ? "Saved." : "That did not save. Try again.") })
      if (res.ok && res.id && id === null) router.push(`/admin/quotes/${res.id}`)
      else if (res.ok) router.refresh()
    })
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-xl font-bold">The customer</legend>
        <Field id="q-email" label="Email address" hint="The family signs in with this email to open the quote." error={errors.email}>
          {(a) => <Input {...a} type="email" autoComplete="off" value={v.email} onChange={(e) => set("email", e.target.value)} />}
        </Field>
        <Field id="q-name" label="Name (optional)" hint="Used to greet them in the email." error={errors.fullName}>
          {(a) => <Input {...a} value={v.fullName} onChange={(e) => set("fullName", e.target.value)} />}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-xl font-bold">The care</legend>
        <Field id="q-service" label="Service" hint="Matching looks for caregivers approved for this service." error={errors.serviceCode}>
          {(a) => (
            <Dropdown
              {...a}
              value={v.serviceCode}
              onChange={(x) => set("serviceCode", x)}
              options={services.map((s) => ({ value: s.code, label: s.name }))}
              placeholder="Choose the service"
            />
          )}
        </Field>
        <Field id="q-title" label="Title" hint="For example: Overnight care for two weeks after surgery." error={errors.title}>
          {(a) => <Input {...a} value={v.title} maxLength={120} onChange={(e) => set("title", e.target.value)} />}
        </Field>
        <Field
          id="q-desc"
          label="What is included"
          hint="The family and the caregiver both see this. Say what the caregiver will do, and anything not included."
          error={errors.description}
        >
          {(a) => <Textarea {...a} rows={5} value={v.description} onChange={(e) => set("description", e.target.value)} />}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-xl font-bold">When</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="q-start" label="First day" error={errors.startDate}>
            {(a) => (
              <DatePicker
                {...a}
                value={v.startDate}
                min={addDays(today, 1)}
                max={addDays(today, 180)}
                onChange={(x) => setV((cur) => ({ ...cur, startDate: x, endDate: cur.endDate && cur.endDate >= x ? cur.endDate : x }))}
              />
            )}
          </Field>
          <Field id="q-end" label="Last day" hint="The same as the first day for one day of care." error={errors.endDate}>
            {(a) => (
              <DatePicker {...a} value={v.endDate} min={v.startDate || addDays(today, 1)} max={addDays(v.startDate || today, 366)} onChange={(x) => set("endDate", x)} />
            )}
          </Field>
          <Field id="q-time" label="Start time each day" error={errors.startTime}>
            {(a) => <TimePicker {...a} value={v.startTime} from="00:00" to="23:30" onChange={(x) => set("startTime", x)} />}
          </Field>
          <Field id="q-hours" label="Hours each day" hint="Up to 24. Overnight care can run past midnight." error={errors.hoursPerDay}>
            {(a) => <Input {...a} inputMode="decimal" value={v.hoursPerDay} onChange={(e) => set("hoursPerDay", e.target.value)} />}
          </Field>
        </div>
        {!oneDay && (
          <fieldset aria-describedby={errors.weekdays ? "q-days-error" : undefined}>
            <legend className="font-bold">Days of the week</legend>
            <div className="mt-1 flex flex-wrap gap-x-2">
              {WEEKDAY_SHORT.map((d, i) => (
                <CheckboxRow
                  key={d}
                  label={<span aria-label={WEEKDAY_LONG[i]}>{d}</span>}
                  checked={v.weekdays.includes(i)}
                  onChange={(e) => set("weekdays", e.target.checked ? [...v.weekdays, i] : v.weekdays.filter((x) => x !== i))}
                />
              ))}
            </div>
            {errors.weekdays && (
              <p id="q-days-error" className="text-base font-bold text-destructive">
                {errors.weekdays}
              </p>
            )}
          </fieldset>
        )}
        {days > 0 && (
          <p className="text-muted-foreground">
            {days} care {days === 1 ? "day" : "days"}.
          </p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-xl font-bold">Price</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="q-price" label="Care price (₦)" hint="For all of the care in this quote." error={errors.price}>
            {(a) => <Input {...a} inputMode="decimal" value={v.price} onChange={(e) => set("price", e.target.value)} />}
          </Field>
          <Field id="q-commission" label="Loving Keepers commission (%)" hint="Kept from the care price. The caregiver gets the rest." error={errors.commissionPercent}>
            {(a) => <Input {...a} inputMode="decimal" value={v.commissionPercent} onChange={(e) => set("commissionPercent", e.target.value)} />}
          </Field>
        </div>
        {price !== null && commissionOk && (
          <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl bg-mist p-4">
            <dt>Customer pays (with the {familyFeeBps / 100}% booking fee)</dt>
            <dd className="text-right font-bold">{formatNaira(price + applyBps(price, familyFeeBps))}</dd>
            <dt>Caregiver earns</dt>
            <dd className="text-right">{formatNaira(price - applyBps(price, Math.round(commission * 100)))}</dd>
            <dt>Loving Keepers keeps (before payment fees)</dt>
            <dd className="text-right">{formatNaira(applyBps(price, Math.round(commission * 100)) + applyBps(price, familyFeeBps))}</dd>
            {days > 1 && (
              <>
                <dt>Care price per day</dt>
                <dd className="text-right">{formatNaira(Math.round(price / days))}</dd>
              </>
            )}
          </dl>
        )}
        <p className="text-base text-muted-foreground">
          Families abroad pay a higher booking fee, and the care assessment fee is added for a first booking where it applies, as for any request.
        </p>
        <Field id="q-expires" label="Open until" hint="The last day the family can accept. On or before the first day of care." error={errors.expiresOn}>
          {(a) => <DatePicker {...a} value={v.expiresOn} min={today} max={v.startDate || addDays(today, 180)} onChange={(x) => set("expiresOn", x)} />}
        </Field>
      </fieldset>

      <Field id="q-note" label="Staff note (optional)" hint="Only staff see this." error={errors.staffNote}>
        {(a) => <Textarea {...a} rows={2} value={v.staffNote} onChange={(e) => set("staffNote", e.target.value)} />}
      </Field>

      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" className="self-start" loading={pending}>
        {id ? "Save draft" : "Save as draft"}
      </Button>
    </form>
  )
}

function useAction() {
  const router = useRouter()
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn()
      setResult(res)
      if (res.ok) (after ?? router.refresh)()
    })
  return { result, pending, run, router }
}

function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null
  return <FormMessage tone={result.ok ? "info" : "error"}>{result.message ?? (result.ok ? "Done." : "That did not work. Try again.")}</FormMessage>
}

/** Send (or send again), withdraw and delete, with a confirmation step for each. */
export function QuoteActions({ id, status, email }: { id: string; status: "draft" | "sent"; email: string }) {
  const { result, pending, run, router } = useAction()
  const [confirm, setConfirm] = useState<"send" | "withdraw" | "delete" | null>(null)

  const prompts = {
    send: { text: `Email the quote to ${email}?`, yes: status === "draft" ? "Yes, send it" : "Yes, send it again", go: () => run(() => sendQuote(id)) },
    withdraw: { text: "The family will no longer be able to accept it.", yes: "Yes, withdraw it", go: () => run(() => withdrawQuote(id)) },
    delete: { text: "Delete this draft? This cannot be undone.", yes: "Yes, delete it", go: () => run(() => deleteDraft(id), () => router.push("/admin/quotes")) },
  }

  return (
    <div className="flex flex-col gap-3">
      {confirm ? (
        <div className="flex flex-wrap items-center gap-3">
          <span>{prompts[confirm].text}</span>
          <Button
            type="button"
            loading={pending}
            onClick={() => {
              prompts[confirm].go()
              setConfirm(null)
            }}
          >
            {prompts[confirm].yes}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button type="button" loading={pending} onClick={() => setConfirm("send")}>
            {status === "draft" ? "Send to the family" : "Send the email again"}
          </Button>
          {status === "sent" && (
            <Button type="button" variant="outline" onClick={() => setConfirm("withdraw")}>
              Withdraw
            </Button>
          )}
          {status === "draft" && (
            <Button type="button" variant="ghost" onClick={() => setConfirm("delete")}>
              Delete draft
            </Button>
          )}
        </div>
      )}
      <Result result={result} />
    </div>
  )
}
