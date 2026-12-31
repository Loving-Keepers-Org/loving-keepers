"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { saveCustomCareDetails, setCustomCareStatus } from "@/app/admin/custom-care/actions"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Dropdown } from "@/components/ui/pickers"
import { Textarea } from "@/components/ui/textarea"
import { CUSTOM_CARE_STATUSES, CUSTOM_CARE_STATUS_HINT, CUSTOM_CARE_STATUS_LABEL, type CustomCareStatus } from "@/lib/admin/custom-care"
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

export function CustomCareStatusForm({ id, current }: { id: string; current: CustomCareStatus }) {
  const [status, setStatus] = useState("")
  const [closedReason, setClosedReason] = useState("")
  const { result, pending, save, errors } = useSave()
  const options = CUSTOM_CARE_STATUSES.filter((s) => s !== current).map((s) => ({ value: s, label: CUSTOM_CARE_STATUS_LABEL[s], hint: CUSTOM_CARE_STATUS_HINT[s] }))
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save(
          () => setCustomCareStatus(id, { status, closedReason }),
          () => {
            setStatus("")
            setClosedReason("")
          },
        )
      }}
    >
      <Field id="cc-status" label="Move to" hint={status ? CUSTOM_CARE_STATUS_HINT[status as CustomCareStatus] : "Sending a quote and the family's answer move it on by themselves."} error={errors.status}>
        {(a) => <Dropdown {...a} value={status} onChange={setStatus} options={options} placeholder="Choose the new status" />}
      </Field>
      {status === "closed" && (
        <Field id="cc-closed" label="Why it did not go ahead" error={errors.closedReason}>
          {(a) => <Input {...a} maxLength={500} value={closedReason} onChange={(e) => setClosedReason(e.target.value)} />}
        </Field>
      )}
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" className="self-start" loading={pending} disabled={!status}>
        Change status
      </Button>
    </form>
  )
}

export function CustomCareDetailsForm({ id, initial, staff }: { id: string; initial: { ownerId: string; staffNote: string }; staff: { id: string; name: string }[] }) {
  const [v, setV] = useState(initial)
  const { result, pending, save, errors } = useSave()
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save(() => saveCustomCareDetails(id, v))
      }}
    >
      <Field id="cc-owner" label="Handled by" error={errors.ownerId}>
        {(a) => (
          <Dropdown
            {...a}
            value={v.ownerId}
            onChange={(x) => setV((c) => ({ ...c, ownerId: x }))}
            options={[{ value: "", label: "No one yet" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
            placeholder="No one yet"
          />
        )}
      </Field>
      <Field id="cc-note-staff" label="Team notes" hint="Only staff see this." error={errors.staffNote}>
        {(a) => <Textarea {...a} rows={4} maxLength={4000} value={v.staffNote} onChange={(e) => setV((c) => ({ ...c, staffNote: e.target.value }))} />}
      </Field>
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Save details
      </Button>
    </form>
  )
}
