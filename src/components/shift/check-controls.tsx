"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { checkIn, checkOut } from "@/app/caregiver/shift-actions"
import { DRINKING, EATING, MEDICINE, MOOD, SUMMARY_MIN, tasksForService, type Intake, type Medicine, type Mood, type VisitTask } from "@/lib/validation/visit-log"
import { CheckGroup, RadioGroup, YesNo } from "./choice"
import { IncidentForm } from "./incident-form"
import { getPosition } from "./location"

const LOCATION_NOTE = "Your phone asks to share your location. It is saved with the time so the family and our team know you arrived."

export function CheckInButton({ bookingId, slotStart }: { bookingId: string; slotStart: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-3">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        type="button"
        loading={pending}
        className="self-start"
        onClick={() =>
          start(async () => {
            setError(null)
            const pos = await getPosition()
            const res = await checkIn(bookingId, slotStart, pos?.lat ?? null, pos?.lng ?? null)
            if (!res.ok) setError(res.message ?? "That did not go through. Try again.")
          })
        }
      >
        Check in
      </Button>
      <p className="text-base text-muted-foreground">{LOCATION_NOTE}</p>
    </div>
  )
}

/**
 * Check-out with the visit log. Every question must be answered; if something went wrong, the incident
 * report is filled in first (the database refuses the check-out until it exists).
 */
export function CheckOutForm({
  visitId,
  bookingId,
  serviceCode,
  recipientFirstName,
  incidentFiled,
}: {
  visitId: string
  bookingId: string
  serviceCode: string | null
  recipientFirstName: string
  incidentFiled: boolean
}) {
  const router = useRouter()
  const id = (f: string) => `log-${f}-${visitId}`
  const name = recipientFirstName || "them"
  const [tasks, setTasks] = useState<VisitTask[]>([])
  const [ate, setAte] = useState<Intake | null>(null)
  const [drank, setDrank] = useState<Intake | null>(null)
  const [mood, setMood] = useState<Mood | null>(null)
  const [medicine, setMedicine] = useState<Medicine | null>(null)
  const [changed, setChanged] = useState<boolean | null>(null)
  const [changeDetails, setChangeDetails] = useState("")
  const [summary, setSummary] = useState("")
  const [followUp, setFollowUp] = useState("")
  const [hadIncident, setHadIncident] = useState<boolean | null>(incidentFiled ? true : null)
  const [filed, setFiled] = useState(incidentFiled)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const taskOptions = tasksForService(serviceCode).map((t) => [t.code, t.label] as const)
  const needsReport = hadIncident === true && !filed

  return (
    <div className="flex flex-col gap-6 rounded-lg p-4 ring-1 ring-line">
      <div>
        <p className="text-lg font-bold">Visit log</p>
        <p className="text-base text-muted-foreground">
          Fill this in before you check out. Be specific and stick to facts. The family reads it, and it is the record of this visit if questions come up later.
        </p>
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}

      <CheckGroup name={id("tasks")} legend="What did you do during the visit?" hint="Tick everything you did." options={taskOptions} value={tasks} onChange={setTasks} error={errors.tasks} />
      <RadioGroup name={id("ate")} legend={`How much did ${name} eat?`} options={EATING} value={ate} onChange={setAte} error={errors.ate} columns />
      <RadioGroup name={id("drank")} legend={`How much did ${name} drink?`} options={DRINKING} value={drank} onChange={setDrank} error={errors.drank} columns />
      <RadioGroup name={id("mood")} legend={`How did ${name} seem?`} options={MOOD} value={mood} onChange={setMood} error={errors.mood} columns />
      <RadioGroup
        name={id("medicine")}
        legend="Medicines"
        hint="Caregivers remind; they do not give medicines."
        options={MEDICINE}
        value={medicine}
        onChange={setMedicine}
        error={errors.medicine}
        columns
      />

      <YesNo
        name={id("changed")}
        legend="Was anything different from usual?"
        hint="For example: health, sleep, appetite, skin, walking, memory, mood or behaviour."
        value={changed}
        onChange={setChanged}
        error={errors.changed}
      />
      {changed && (
        <Field id={id("change")} label="What was different?" error={errors.changeDetails}>
          {(a) => <Textarea {...a} rows={3} value={changeDetails} onChange={(e) => setChangeDetails(e.target.value)} maxLength={2000} />}
        </Field>
      )}

      <Field
        id={id("summary")}
        label="What happened during the visit?"
        hint={`In order, with times if you can: what you did, what ${name} said and did, visitors, calls, anything the family should know. At least ${SUMMARY_MIN} characters.`}
        error={errors.summary}
      >
        {(a) => <Textarea {...a} rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={4000} />}
      </Field>

      <Field id={id("follow")} label="Anything to follow up? (optional)" hint="For example: running low on something, an appointment coming up, a question for the family." error={errors.followUp}>
        {(a) => <Textarea {...a} rows={2} value={followUp} onChange={(e) => setFollowUp(e.target.value)} maxLength={1000} />}
      </Field>

      <YesNo
        name={id("incident")}
        legend="Did anything go wrong?"
        hint="A fall or near fall, an injury, something broken, a safety worry, or anything else that needs an incident report."
        value={hadIncident}
        onChange={setHadIncident}
        error={errors.hadIncident}
      />
      {hadIncident && filed && <p className="rounded-md bg-mist p-3 text-base">Your incident report is sent. You can check out.</p>}
      {needsReport && (
        <div className="rounded-lg bg-mist p-4">
          <IncidentForm
            bookingId={bookingId}
            visitId={visitId}
            recipientFirstName={name}
            onFiled={() => {
              setFiled(true)
              router.refresh()
            }}
          />
        </div>
      )}

      <Button
        type="button"
        loading={pending}
        disabled={needsReport}
        className="self-start"
        onClick={() =>
          start(async () => {
            setError(null)
            setErrors({})
            const pos = await getPosition()
            const res = await checkOut(visitId, pos?.lat ?? null, pos?.lng ?? null, {
              tasks,
              ate: ate as Intake,
              drank: drank as Intake,
              mood: mood as Mood,
              medicine: medicine as Medicine,
              changed: changed as boolean,
              changeDetails: changed ? changeDetails : "",
              summary,
              followUp,
              hadIncident: hadIncident as boolean,
            })
            if (!res.ok) {
              setErrors(res.fieldErrors ?? {})
              setError(res.message ?? (res.fieldErrors ? "Some answers are missing. Check the visit log." : "That did not go through. Try again."))
            }
          })
        }
      >
        Check out
      </Button>
      {needsReport && <p className="text-base text-muted-foreground">Send the incident report above, then check out.</p>}
    </div>
  )
}
