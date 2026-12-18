"use client"

import { useEffect, useRef, useState } from "react"
import { useForm, useWatch, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"
import { createRequest, getQuote, type Quote } from "@/app/family/actions"
import { requestSchema, WEEKDAYS, type RequestInput } from "@/lib/validation/family"
import { QUIZ_STORAGE_KEY, readQuizChoice } from "@/lib/quiz-choice"

export type WizardRecipient = { id: string; name: string; note?: string }
export type WizardService = { code: string; name: string; description: string; minHours: number }
export type WizardPackage = { code: string; name: string; kind: "shift" | "weekly" | "monthly"; days: number; hours: number; serviceCode: string | null }

const STEPS: { title: string; fields: Path<RequestInput>[] }[] = [
  { title: "Who", fields: ["recipientId"] },
  { title: "Service", fields: ["serviceCode", "mode", "packageCode"] },
  { title: "When", fields: ["startDate", "startTime", "hours", "weekdays"] },
  { title: "Details", fields: ["duties", "notes"] },
  { title: "Check and send", fields: [] },
]

export function RequestWizard({
  recipients,
  services,
  packages,
  minDate,
  maxDate,
  leadHours,
  initialRecipient,
}: {
  recipients: WizardRecipient[]
  services: WizardService[]
  packages: WizardPackage[]
  minDate: string
  maxDate: string
  leadHours: number
  initialRecipient?: string
}) {
  const [step, setStep] = useState(initialRecipient ? 1 : 0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const form = useForm<RequestInput>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      recipientId: initialRecipient ?? (recipients.length === 1 ? recipients[0].id : ""),
      serviceCode: "",
      mode: "hourly",
      packageCode: "",
      packageKind: "",
      packageDays: 0,
      startDate: "",
      startTime: "09:00",
      hours: services[0]?.minHours ?? 5,
      weekdays: [],
      duties: "",
      notes: "",
    },
  })
  const { pending, result, onSubmit } = useActionForm(form, createRequest)
  const e = form.formState.errors
  const v = useWatch({ control: form.control })

  const service = services.find((s) => s.code === v.serviceCode)
  const pkgChoices = packages.filter((p) => p.serviceCode === null || p.serviceCode === v.serviceCode)
  const pkg = v.mode === "package" ? packages.find((p) => p.code === v.packageCode) : undefined
  const recipient = recipients.find((r) => r.id === v.recipientId)

  // Live quote from the server, at most one request per pause in typing; late answers are dropped.
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const seq = useRef(0)
  const quoteKey = JSON.stringify([v.serviceCode, v.mode, v.packageCode, v.packageKind, v.hours, v.weekdays])
  useEffect(() => {
    if (!v.serviceCode || (v.mode === "package" && !v.packageCode)) {
      setQuote(null)
      return
    }
    const id = ++seq.current
    setQuoting(true)
    const t = setTimeout(async () => {
      const q = await getQuote({
        serviceCode: v.serviceCode ?? "",
        mode: v.mode ?? "hourly",
        packageCode: v.packageCode ?? "",
        packageKind: v.packageKind ?? "",
        hours: v.hours ?? 0,
        weekdays: (v.weekdays ?? []).filter((d): d is number => typeof d === "number"),
      })
      if (id === seq.current) {
        setQuote(q)
        setQuoting(false)
      }
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey])

  // Start from what the home page quiz suggested, if this browser kept a recent answer. Used once.
  const [fromQuiz, setFromQuiz] = useState(false)
  useEffect(() => {
    let choice = null
    try {
      choice = readQuizChoice(localStorage.getItem(QUIZ_STORAGE_KEY))
      localStorage.removeItem(QUIZ_STORAGE_KEY)
    } catch {
      return
    }
    const svc = choice && services.find((x) => x.code === choice.serviceCode)
    if (!choice || !svc) return
    form.setValue("serviceCode", svc.code)
    const p = choice.mode === "package" ? packages.find((x) => x.code === choice.packageCode && (x.serviceCode === null || x.serviceCode === svc.code)) : undefined
    if (p) {
      form.setValue("mode", "package")
      choosePackage(p.code)
    } else {
      form.setValue("mode", "hourly")
      form.setValue("hours", Math.max(choice.hours, svc.minHours))
    }
    setFromQuiz(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A server error after "Send" moves you back to the step with that field.
  useEffect(() => {
    const bad = Object.keys(result?.fieldErrors ?? {})
    const at = STEPS.findIndex((s) => s.fields.some((f) => bad.includes(f)))
    if (at >= 0) setStep(at)
  }, [result])

  function go(to: number) {
    setStep(to)
    requestAnimationFrame(() => headingRef.current?.focus())
  }

  async function next() {
    const fields = STEPS[step].fields
    const ok = await form.trigger(fields, { shouldFocus: true })
    if (!ok) return
    if (step === 2 && v.mode === "hourly" && service && Number(v.hours) < service.minHours) {
      form.setError("hours", { message: `Book at least ${service.minHours} hours` }, { shouldFocus: true })
      return
    }
    go(step + 1)
  }

  function choosePackage(code: string) {
    const p = packages.find((x) => x.code === code)
    form.setValue("packageCode", code, { shouldValidate: form.formState.isSubmitted })
    form.setValue("packageKind", p?.kind ?? "")
    form.setValue("packageDays", p?.days ?? 0)
    form.setValue("weekdays", [])
  }

  function toggleDay(day: number, on: boolean) {
    const cur = (form.getValues("weekdays") ?? []).filter((d) => d !== day)
    form.setValue("weekdays", on ? [...cur, day].sort() : cur, { shouldValidate: form.formState.isSubmitted })
  }

  const needDays = pkg && pkg.kind !== "shift" ? pkg.days : 0

  return (
    <div className="flex flex-col gap-8">
      <nav aria-label="Request steps">
        <p className="text-base text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </p>
        <ol className="mt-3 flex flex-wrap gap-2">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => go(i)}
                aria-current={i === step ? "step" : undefined}
                className={
                  "inline-flex min-h-11 items-center rounded-md px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:text-muted-foreground " +
                  (i === step ? "bg-foreground font-bold text-background" : "bg-card enabled:hover:bg-mist")
                }
              >
                {i + 1}. {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl outline-none">
          {["Who is the care for?", "What kind of care?", "When should it start?", "Anything the caregiver should know?", "Check your request"][step]}
        </h2>
        {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
        {fromQuiz && step === 1 && (
          <FormMessage tone="info">We have chosen the service from your answers on our home page. You can change it.</FormMessage>
        )}

        {step === 0 && (
          <fieldset className="flex flex-col gap-1" aria-describedby={e.recipientId ? "recipientId-error" : undefined}>
            <legend className="sr-only">Who the care is for</legend>
            {recipients.map((r) => (
              <label key={r.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-mist">
                <input type="radio" value={r.id} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" {...form.register("recipientId")} />
                <span className="flex flex-col">
                  <span className="font-bold">{r.name}</span>
                  {r.note && <span className="text-base text-muted-foreground">{r.note}</span>}
                </span>
              </label>
            ))}
            {e.recipientId && (
              <p id="recipientId-error" className="text-base font-bold text-destructive">
                {e.recipientId.message}
              </p>
            )}
          </fieldset>
        )}

        {step === 1 && (
          <>
            <fieldset className="flex flex-col gap-1" aria-describedby={e.serviceCode ? "serviceCode-error" : undefined}>
              <legend className="mb-2 font-bold">Service</legend>
              {services.map((s) => (
                <label key={s.code} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-mist">
                  <input
                    type="radio"
                    value={s.code}
                    className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
                    {...form.register("serviceCode", {
                      onChange: () => {
                        choosePackage("")
                        form.setValue("hours", Math.max(Number(form.getValues("hours")) || 0, s.minHours))
                      },
                    })}
                  />
                  <span className="flex flex-col">
                    <span className="font-bold">{s.name}</span>
                    <span className="text-base text-muted-foreground">{s.description}</span>
                  </span>
                </label>
              ))}
              {e.serviceCode && (
                <p id="serviceCode-error" className="text-base font-bold text-destructive">
                  {e.serviceCode.message}
                </p>
              )}
            </fieldset>
            {service && pkgChoices.length > 0 && (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-2 font-bold">How would you like to book?</legend>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-mist">
                  <input type="radio" value="hourly" className="size-5 accent-[var(--accent)]" {...form.register("mode", { onChange: () => choosePackage("") })} />
                  By the hour (at least {service.minHours} hours)
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-mist">
                  <input type="radio" value="package" className="size-5 accent-[var(--accent)]" {...form.register("mode")} />
                  A package: a set shift, or regular care each week or month
                </label>
              </fieldset>
            )}
            {v.mode === "package" && (
              <Field id="packageCode" label="Package" error={e.packageCode?.message}>
                {(a) => (
                  <Select {...a} value={v.packageCode ?? ""} onChange={(ev) => choosePackage(ev.target.value)}>
                    <option value="">Choose</option>
                    {pkgChoices.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id="startDate"
                label={pkg && pkg.kind !== "shift" ? "First day" : "Date"}
                hint={`At least ${leadHours} hours from now, so we can match a caregiver.`}
                error={e.startDate?.message}
              >
                {(a) => <Input {...a} type="date" min={minDate} max={maxDate} {...form.register("startDate")} />}
              </Field>
              <Field id="startTime" label="Start time" hint="Local time in Nigeria (WAT)." error={e.startTime?.message}>
                {(a) => <Input {...a} type="time" step={900} {...form.register("startTime")} />}
              </Field>
            </div>
            {v.mode === "hourly" ? (
              <Field
                id="hours"
                label="How many hours?"
                hint={service ? `Whole hours, at least ${service.minHours}.` : undefined}
                error={e.hours?.message}
              >
                {(a) => <Input {...a} type="number" inputMode="numeric" min={service?.minHours ?? 1} max={24} className="max-w-32" {...form.register("hours")} />}
              </Field>
            ) : (
              pkg && <p>{pkg.hours} hours each day.</p>
            )}
            {needDays > 0 && (
              <fieldset className="flex flex-col gap-1" aria-describedby={e.weekdays ? "weekdays-error" : "weekdays-hint"}>
                <legend className="font-bold">Which days each week?</legend>
                <p id="weekdays-hint" className="mb-2 text-base text-muted-foreground">
                  Choose {needDays} days. Chosen: {(v.weekdays ?? []).length}.
                </p>
                <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                  {WEEKDAYS.map((d) => {
                    const checked = (v.weekdays ?? []).includes(d.value)
                    return (
                      <label key={d.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-mist">
                        <input
                          type="checkbox"
                          className="size-5 accent-[var(--accent)]"
                          checked={checked}
                          disabled={!checked && (v.weekdays ?? []).length >= needDays}
                          onChange={(ev) => toggleDay(d.value, ev.target.checked)}
                        />
                        {d.label}
                      </label>
                    )
                  })}
                </div>
                {e.weekdays && (
                  <p id="weekdays-error" className="text-base font-bold text-destructive">
                    {e.weekdays.message}
                  </p>
                )}
              </fieldset>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <Field
              id="duties"
              label="What would you like help with?"
              hint="For example: company and conversation, light meals, a walk, school pickup. Caregivers do not give medical or nursing care."
              error={e.duties?.message}
            >
              {(a) => <Textarea {...a} {...form.register("duties")} />}
            </Field>
            <Field
              id="notes"
              label="Anything else (optional)"
              hint="Gate codes, pets, languages spoken at home. Coordinators read this; caregivers see it once booked."
              error={e.notes?.message}
            >
              {(a) => <Textarea {...a} rows={3} {...form.register("notes")} />}
            </Field>
          </>
        )}

        {step === 4 && (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <dt className="font-bold">For</dt>
            <dd>{recipient?.name}</dd>
            <dt className="font-bold">Service</dt>
            <dd>
              {service?.name}
              {pkg ? `, ${pkg.name}` : ""}
            </dd>
            <dt className="font-bold">Starts</dt>
            <dd>
              {v.startDate} at {v.startTime}
            </dd>
            <dt className="font-bold">Hours</dt>
            <dd>{pkg ? `${pkg.hours} a day` : `${v.hours}`}</dd>
            {needDays > 0 && (
              <>
                <dt className="font-bold">Days</dt>
                <dd>
                  {WEEKDAYS.filter((d) => (v.weekdays ?? []).includes(d.value))
                    .map((d) => d.label)
                    .join(", ")}
                </dd>
              </>
            )}
            <dt className="font-bold">Help with</dt>
            <dd className="whitespace-pre-line">{v.duties || "Not given"}</dd>
          </dl>
        )}

        <QuotePanel quote={quote} loading={quoting} />

        <div className="flex flex-wrap gap-3">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => go(step - 1)}>
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={next}>
              Continue
            </Button>
          ) : (
            <Button type="submit" loading={pending}>
              Send request
            </Button>
          )}
        </div>
        {step === STEPS.length - 1 && (
          <p className="text-base text-muted-foreground">
            Sending this does not charge you. A coordinator checks the request and sends you up to 3 caregivers to choose
            from. You pay when you confirm one.
          </p>
        )}
      </form>
    </div>
  )
}

function QuotePanel({ quote, loading }: { quote: Quote | null; loading: boolean }) {
  return (
    <section aria-labelledby="quote-heading" aria-live="polite" aria-busy={loading} className="rounded-xl bg-mist p-5">
      <h3 id="quote-heading" className="text-lg">
        Price
      </h3>
      {!quote ? (
        <p className="mt-2 text-muted-foreground">{loading ? "Working out the price…" : "Choose a service to see the price."}</p>
      ) : !quote.ok ? (
        <p className="mt-2">{quote.message}</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5">
            <dt>Care ({quote.hours} hours)</dt>
            <dd className="text-right tabular-nums">{quote.service}</dd>
            <dt>Payment and protection fee ({quote.feePercent})</dt>
            <dd className="text-right tabular-nums">{quote.fee}</dd>
            <dt className="font-bold">Total</dt>
            <dd className="text-right font-bold tabular-nums">{quote.total}</dd>
          </dl>
          <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-base text-muted-foreground">
            {quote.international && <li>The fee is higher for cards issued outside Nigeria.</li>}
            {quote.assessmentFee && <li>A one-time care assessment fee of {quote.assessmentFee} is paid before your first booking and taken off its price.</li>}
            {quote.transportAtCost && <li>Transport to and from appointments is charged at cost, on top of this.</li>}
            {quote.needsReview && <li>A coordinator confirms this price before you pay.</li>}
            {loading && <li>Updating…</li>}
          </ul>
        </>
      )}
    </section>
  )
}
