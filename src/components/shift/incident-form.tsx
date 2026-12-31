"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DatePicker, TimePicker } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { reportIncident } from "@/app/caregiver/shift-actions"
import type { AlertResult } from "@/lib/notify/shift"
import {
  INCIDENT_CATEGORY,
  INCIDENT_SEVERITY,
  INCIDENT_TOLD,
  SERIOUS_CATEGORIES,
  type IncidentCategory,
  type IncidentSeverity,
  type IncidentTold,
} from "@/lib/validation/visit-log"
import { CheckGroup, RadioGroup, YesNo } from "./choice"
import { getPosition } from "./location"

// "2026-12-31T14:05" in the phone's own time zone: the date and time pickers each take one half.
function addDaysIso(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function localNow() {
  const d = new Date()
  d.setSeconds(0, 0)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/**
 * The caregiver's structured incident report. Admins are alerted the moment it is sent; the family
 * side gets a message; the emergency contact is texted only when it is serious.
 */
export function IncidentForm({
  bookingId,
  visitId,
  recipientFirstName,
  onFiled,
  onCancel,
}: {
  bookingId: string
  visitId: string | null
  recipientFirstName: string
  onFiled: (result: AlertResult) => void
  onCancel?: () => void
}) {
  const id = (f: string) => `incident-${f}-${visitId ?? bookingId}`
  const [category, setCategory] = useState<IncidentCategory | null>(null)
  const [occurred, setOccurred] = useState(localNow)
  const [where, setWhere] = useState("")
  const [what, setWhat] = useState("")
  const [injured, setInjured] = useState<boolean | null>(null)
  const [injuryDetails, setInjuryDetails] = useState("")
  const [action, setAction] = useState("")
  const [told, setTold] = useState<IncidentTold[]>([])
  const [witnesses, setWitnesses] = useState("")
  const [severity, setSeverity] = useState<IncidentSeverity | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const forcedSerious = injured === true || (category !== null && SERIOUS_CATEGORIES.includes(category))

  function send() {
    start(async () => {
      setErrors({})
      setMessage(null)
      const when = new Date(occurred)
      const pos = await getPosition()
      const res = await reportIncident(
        bookingId,
        visitId,
        {
          category: category as IncidentCategory,
          occurredAt: Number.isNaN(when.getTime()) ? "" : when.toISOString(),
          where,
          what,
          injured: injured as boolean,
          injuryDetails: injured ? injuryDetails : "",
          action,
          told,
          witnesses,
          severity: (forcedSerious ? "high" : severity) as IncidentSeverity,
        },
        pos?.lat ?? null,
        pos?.lng ?? null,
      )
      if ("result" in res) onFiled(res.result)
      else {
        setErrors(res.fieldErrors ?? {})
        setMessage(res.message ?? null)
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-lg font-bold">Incident report</p>
        <p className="text-base text-muted-foreground">
          Write down exactly what happened, in your own words, while it is fresh. Only facts: what you saw, heard and did. Our team reads it straight away. If
          someone is in danger, use the Emergency button or call 112 first.
        </p>
      </div>
      {message && <FormMessage tone="error">{message}</FormMessage>}

      <RadioGroup name={id("category")} legend="What happened?" options={INCIDENT_CATEGORY} value={category} onChange={setCategory} error={errors.category} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id("when")} label="When did it happen?" error={errors.occurredAt}>
          {(a) => (
            <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              <DatePicker {...a} value={occurred.slice(0, 10)} onChange={(d) => setOccurred(`${d}T${occurred.slice(11, 16)}`)} min={addDaysIso(localNow().slice(0, 10), -30)} max={localNow().slice(0, 10)} />
              <TimePicker
                id={`${a.id}-time`}
                aria-describedby={a["aria-describedby"]}
                aria-invalid={a["aria-invalid"]}
                value={occurred.slice(11, 16)}
                onChange={(t) => setOccurred(`${occurred.slice(0, 10)}T${t}`)}
                from="00:00"
                to="23:30"
              />
            </div>
          )}
        </Field>
        <Field id={id("where")} label="Where did it happen?" hint="For example: the bathroom, the stairs, outside the house." error={errors.where}>
          {(a) => <Input {...a} value={where} onChange={(e) => setWhere(e.target.value)} maxLength={200} />}
        </Field>
      </div>

      <Field
        id={id("what")}
        label="Describe what happened"
        hint={`Step by step: what ${recipientFirstName} was doing, what you saw, what was said, how it ended.`}
        error={errors.what}
      >
        {(a) => <Textarea {...a} rows={5} value={what} onChange={(e) => setWhat(e.target.value)} maxLength={4000} />}
      </Field>

      <YesNo name={id("injured")} legend="Was anyone hurt?" value={injured} onChange={setInjured} error={errors.injured} />
      {injured && (
        <Field id={id("injury")} label="Who was hurt, and how?" hint="Where on the body, and what it looked like. Do not guess at causes." error={errors.injuryDetails}>
          {(a) => <Textarea {...a} rows={3} value={injuryDetails} onChange={(e) => setInjuryDetails(e.target.value)} maxLength={2000} />}
        </Field>
      )}

      <Field id={id("action")} label="What did you do?" hint="For example: helped them sit, checked for injuries, called the family, stayed with them." error={errors.action}>
        {(a) => <Textarea {...a} rows={3} value={action} onChange={(e) => setAction(e.target.value)} maxLength={2000} />}
      </Field>

      <CheckGroup name={id("told")} legend="Who have you told so far?" hint="Tick all that apply. Leave empty if nobody yet." options={INCIDENT_TOLD} value={told} onChange={setTold} error={errors.told} />

      <Field id={id("witnesses")} label="Was anyone else there? (optional)" hint="Names and how they are related, if anyone saw it." error={errors.witnesses}>
        {(a) => <Input {...a} value={witnesses} onChange={(e) => setWitnesses(e.target.value)} maxLength={500} />}
      </Field>

      {forcedSerious ? (
        <p className="rounded-md bg-mist p-3 text-base">This is recorded as serious. Our team and {recipientFirstName}&apos;s emergency contact are told at once.</p>
      ) : (
        <RadioGroup name={id("severity")} legend="How serious is it?" options={INCIDENT_SEVERITY} value={severity} onChange={setSeverity} error={errors.severity} />
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="button" loading={pending} onClick={send}>
          Send the report
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  )
}
