"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { requestPlacementPayment, savePlacementDetails, setPlacementStatus } from "@/app/admin/placements/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { DatePicker, Dropdown } from "@/components/ui/pickers"
import { PLACEMENT_STATUSES, PLACEMENT_STATUS_HINT, PLACEMENT_STATUS_LABEL, type PlacementStatus } from "@/lib/admin/placements"
import { formatNaira } from "@/lib/money"
import { PLACEMENT_FEE_KINDS, PLACEMENT_FEE_KIND_LABEL, isPlacementFeeKind, placementFee, type PlacementFeeKind, type PlacementFees } from "@/lib/placement-fee"
import type { ActionResult } from "@/lib/validation/auth"

function useSave() {
  const router = useRouter()
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const save = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn()
      setResult(res)
      if (res.ok) {
        after?.()
        router.refresh()
      }
    })
  return { result, pending, save, errors: result?.fieldErrors ?? {} }
}

export function PlacementStatusForm({ id, current }: { id: string; current: PlacementStatus }) {
  const [status, setStatus] = useState<string>("")
  const [note, setNote] = useState("")
  const [closedReason, setClosedReason] = useState("")
  const { result, pending, save, errors } = useSave()
  const options = PLACEMENT_STATUSES.filter((s) => s !== current).map((s) => ({ value: s, label: PLACEMENT_STATUS_LABEL[s], hint: PLACEMENT_STATUS_HINT[s] }))
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save(
          () => setPlacementStatus(id, { status, note, closedReason }),
          () => {
            setStatus("")
            setNote("")
            setClosedReason("")
          },
        )
      }}
    >
      <Field id="pl-status" label="Move to" hint={status ? PLACEMENT_STATUS_HINT[status as PlacementStatus] : undefined} error={errors.status}>
        {(a) => <Dropdown {...a} value={status} onChange={setStatus} options={options} placeholder="Choose the new status" />}
      </Field>
      {status === "closed" && (
        <Field id="pl-closed" label="Why it did not go ahead" error={errors.closedReason}>
          {(a) => <Input {...a} maxLength={500} value={closedReason} onChange={(e) => setClosedReason(e.target.value)} />}
        </Field>
      )}
      <Field id="pl-note" label="Note for the history (optional)" hint="For example: rang the family, sent three CVs." error={errors.note}>
        {(a) => <Textarea {...a} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" className="self-start" loading={pending} disabled={!status}>
        Change status
      </Button>
    </form>
  )
}

export function PlacementDetailsForm({
  id,
  initial,
  staff,
  today,
}: {
  id: string
  initial: { ownerId: string; startOn: string; followUpUntil: string; staffNote: string }
  staff: { id: string; name: string }[]
  today: string
}) {
  const [v, setV] = useState(initial)
  const { result, pending, save, errors } = useSave()
  const set = (k: keyof typeof v, value: string) => setV((cur) => ({ ...cur, [k]: value }))
  const later = (d: string, years: number) => `${Number(d.slice(0, 4)) + years}${d.slice(4)}`
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save(() => savePlacementDetails(id, v))
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pl-owner" label="Handled by" error={errors.ownerId}>
          {(a) => (
            <Dropdown
              {...a}
              value={v.ownerId}
              onChange={(x) => set("ownerId", x)}
              options={[{ value: "", label: "No one yet" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
              placeholder="No one yet"
            />
          )}
        </Field>
        <Field id="pl-start" label="Caregiver starts" error={errors.startOn}>
          {(a) => <DatePicker {...a} value={v.startOn} min={later(today, -1)} max={later(today, 2)} onChange={(x) => set("startOn", x)} placeholder="Not agreed yet" />}
        </Field>
        <Field id="pl-follow" label="Follow-up until" hint="As set out in the placement agreement." error={errors.followUpUntil}>
          {(a) => (
            <DatePicker {...a} value={v.followUpUntil} min={v.startOn || later(today, -1)} max={later(today, 3)} onChange={(x) => set("followUpUntil", x)} placeholder="Not set" />
          )}
        </Field>
      </div>
      <Field id="pl-note-staff" label="Team notes" hint="Only staff see this." error={errors.staffNote}>
        {(a) => <Textarea {...a} rows={4} maxLength={4000} value={v.staffNote} onChange={(e) => set("staffNote", e.target.value)} />}
      </Field>
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Save details
      </Button>
    </form>
  )
}

/** Ask the family to pay the placement fee: the fixed fee for the kind, plus urgent, per caregiver. */
export function PlacementPaymentForm({
  id,
  fees,
  initial,
  today,
  resend,
}: {
  id: string
  fees: PlacementFees
  initial: { kind: PlacementFeeKind | ""; urgent: boolean; caregivers: number; startOn: string }
  today: string
  resend: boolean
}) {
  const [kind, setKind] = useState<string>(initial.kind)
  const [urgent, setUrgent] = useState(initial.urgent)
  const [caregivers, setCaregivers] = useState(String(initial.caregivers))
  const [startOn, setStartOn] = useState(initial.startOn)
  const { result, pending, save, errors } = useSave()
  const n = Number(caregivers)
  const fee = isPlacementFeeKind(kind) && Number.isInteger(n) && n >= 1 ? placementFee(fees, kind, urgent, n) : null
  const later = (d: string, years: number) => `${Number(d.slice(0, 4)) + years}${d.slice(4)}`
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save(() => requestPlacementPayment(id, { kind, urgent, caregivers: n, startOn }))
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pf-kind" label="Kind of placement" error={errors.kind}>
          {(a) => (
            <Dropdown
              {...a}
              value={kind}
              onChange={setKind}
              options={PLACEMENT_FEE_KINDS.map((k) => ({ value: k, label: `${PLACEMENT_FEE_KIND_LABEL[k]}: ${formatNaira(fees[k])}` }))}
              placeholder="Choose"
            />
          )}
        </Field>
        <Field id="pf-n" label="Caregivers placed" error={errors.caregivers}>
          {(a) => <Input {...a} inputMode="numeric" value={caregivers} onChange={(e) => setCaregivers(e.target.value.replace(/\D/g, "").slice(0, 2))} />}
        </Field>
        <Field id="pf-start" label="Caregiver starts" hint="The replacement guarantee runs from this date." error={errors.startOn}>
          {(a) => <DatePicker {...a} value={startOn} min={today} max={later(today, 1)} onChange={setStartOn} placeholder="Choose the start date" />}
        </Field>
      </div>
      <CheckboxRow
        label={`Urgent: starts within 7 days (+${formatNaira(fees.urgent)} per caregiver)`}
        checked={urgent}
        onChange={(e) => setUrgent(e.target.checked)}
      />
      <p className="text-lg">
        Fee: <span className="font-bold">{fee === null ? "choose the kind of placement" : formatNaira(fee)}</span>
      </p>
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" className="self-start" loading={pending}>
        {resend ? "Send a new payment link" : "Email the family a payment link"}
      </Button>
    </form>
  )
}
