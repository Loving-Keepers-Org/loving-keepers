"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { logIssue, replaceCaregiver, updateIssue } from "@/app/admin/bookings/actions"
import { ISSUE_SEVERITY_LABEL, type IssueSeverity } from "@/lib/admin/issues"
import { formatNaira, nairaToKobo } from "@/lib/money"

type Msg = { tone: "error" | "info"; text: string } | null
const SEVERITY_LABEL = ISSUE_SEVERITY_LABEL
type Severity = IssueSeverity

export function IssueUpdateForm({
  issueId,
  ownerId,
  severity,
  investigating,
  closed,
  staff,
}: {
  issueId: string
  ownerId: string | null
  severity: Severity
  investigating: boolean
  closed: boolean
  staff: { id: string; name: string }[]
}) {
  const [owner, setOwner] = useState(ownerId ?? "")
  const [sev, setSev] = useState<Severity>(severity)
  const [inv, setInv] = useState(investigating)
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          setErrors({})
          setMessage(null)
          const res = await updateIssue({
            issueId,
            ownerId: !closed && owner && owner !== ownerId ? owner : null,
            severity: !closed && sev !== severity ? sev : null,
            investigating: !closed && inv !== investigating ? inv : null,
            note,
          })
          if (res.ok) {
            setNote("")
            setMessage({ tone: "info", text: "Saved." })
          } else {
            setErrors(res.fieldErrors ?? {})
            if (res.message) setMessage({ tone: "error", text: res.message })
          }
        })
      }}
    >
      {!closed && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`owner-${issueId}`} label="Owner" error={errors.owner}>
            {(a) => (
              <Select {...a} value={owner} onChange={(e) => setOwner(e.target.value)}>
                {!ownerId && <option value="">No owner yet</option>}
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id={`sev-${issueId}`} label="Severity" error={errors.severity}>
            {(a) => (
              <Select {...a} value={sev} onChange={(e) => setSev(e.target.value as Severity)}>
                {(Object.keys(SEVERITY_LABEL) as Severity[]).map((k) => (
                  <option key={k} value={k}>
                    {SEVERITY_LABEL[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}
      {!closed && (
        <CheckboxRow
          label="Being investigated"
          description="Shows the issue is being worked on."
          checked={inv}
          onChange={(e) => setInv(e.target.checked)}
        />
      )}
      <Field
        id={`note-${issueId}`}
        label="Add a note"
        hint="Staff only. Saved with your name and the time; notes cannot be edited later."
        error={errors.note}
      >
        {(a) => <Textarea {...a} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        {closed ? "Add the note" : "Save"}
      </Button>
    </form>
  )
}

type IssueType = "complaint" | "dispute" | "incident"

export function LogIssueForm({ bookingId, serviceKobo }: { bookingId: string; serviceKobo: number }) {
  const router = useRouter()
  const [type, setType] = useState<IssueType>("complaint")
  const [severity, setSeverity] = useState<Severity>("medium")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          setErrors({})
          setMessage(null)
          const disputedKobo = type === "dispute" ? nairaToKobo(amount) : 0
          if (disputedKobo === null) return setErrors({ amount: "Enter the disputed amount in naira" })
          const res = await logIssue({ bookingId, type, severity, description, disputedKobo })
          if (res.ok && res.id) router.push(`/admin/issues/${res.id}`)
          else {
            setErrors(res.fieldErrors ?? {})
            if (res.message) setMessage({ tone: "error", text: res.message })
          }
        })
      }}
    >
      <p className="text-muted-foreground">For something reported by phone or WhatsApp. You become the owner.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="log-type" label="Type" error={errors.type}>
          {(a) => (
            <Select {...a} value={type} onChange={(e) => setType(e.target.value as IssueType)}>
              <option value="complaint">Complaint</option>
              <option value="dispute">Payment dispute</option>
              <option value="incident">Incident</option>
            </Select>
          )}
        </Field>
        <Field id="log-severity" label="Severity" error={errors.severity}>
          {(a) => (
            <Select {...a} value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
              {(Object.keys(SEVERITY_LABEL) as Severity[]).map((k) => (
                <option key={k} value={k}>
                  {SEVERITY_LABEL[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {type === "dispute" && (
        <Field
          id="log-amount"
          label="Amount disputed (naira)"
          hint={`At most the care price, ${formatNaira(serviceKobo)}. It is held from the payout.`}
          error={errors.amount}
        >
          {(a) => <Input {...a} inputMode="decimal" className="max-w-48" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
      )}
      <Field id="log-description" label="What was reported" error={errors.description}>
        {(a) => <Textarea {...a} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </Field>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Log the issue
      </Button>
    </form>
  )
}

export type Candidate = { id: string; name: string; detail: string }

export function ReplaceCaregiverForm({
  bookingId,
  candidates,
  paidSplit,
}: {
  bookingId: string
  candidates: Candidate[]
  paidSplit: boolean
}) {
  const [picked, setPicked] = useState("")
  const [reason, setReason] = useState("")
  const [strike, setStrike] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()

  if (!candidates.length)
    return (
      <p className="text-muted-foreground">
        No other caregiver is suitable and free for every visit. Call the family to offer a full refund.
      </p>
    )

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          setErrors({})
          setMessage(null)
          const res = await replaceCaregiver({ bookingId, caregiverId: picked, reason, strike })
          if (res.ok) setMessage({ tone: "info", text: "Caregiver replaced. They have been sent the offer." })
          else {
            setErrors(res.fieldErrors ?? {})
            if (res.message) setMessage({ tone: "error", text: res.message })
          }
        })
      }}
    >
      <fieldset className="flex flex-col gap-2" aria-describedby={errors.caregiverId || errors.caregiver ? "replace-error" : undefined}>
        <legend className="mb-2 font-bold">New caregiver, best match first</legend>
        {candidates.map((c) => (
          <label
            key={c.id}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 ring-1 ring-line hover:bg-mist"
          >
            <input
              type="radio"
              name={`replace-${bookingId}`}
              className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
              value={c.id}
              checked={picked === c.id}
              onChange={() => setPicked(c.id)}
            />
            <span className="flex flex-col">
              <span className="font-bold">{c.name}</span>
              <span className="text-base text-muted-foreground">{c.detail}</span>
            </span>
          </label>
        ))}
        {(errors.caregiverId || errors.caregiver) && (
          <p id="replace-error" className="text-base font-bold text-destructive">
            {errors.caregiverId ?? errors.caregiver}
          </p>
        )}
      </fieldset>
      <Field
        id={`replace-reason-${bookingId}`}
        label="Reason"
        hint="Kept in the audit log, and on the strike if you add one."
        error={errors.reason}
      >
        {(a) => <Textarea {...a} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <CheckboxRow
        label="Give the first caregiver a reliability strike"
        description="Untick if they had a good reason, for example illness with notice."
        checked={strike}
        onChange={(e) => setStrike(e.target.checked)}
      />
      {paidSplit && (
        <p className="text-muted-foreground">
          The family has paid, and in split mode Paystack settles the first caregiver&apos;s share to their subaccount, not the new
          caregiver&apos;s. A money flag will be raised under Money so you can sort out the payment.
        </p>
      )}
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Replace the caregiver
      </Button>
    </form>
  )
}
