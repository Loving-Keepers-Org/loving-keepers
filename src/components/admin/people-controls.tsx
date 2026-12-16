"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { exportPerson, removePerson } from "@/app/admin/people/actions"

type Msg = { tone: "error" | "info"; text: string } | null

export function ExportButton({ profileId, fileName }: { profileId: string; fileName: string }) {
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        className="self-start"
        loading={pending}
        onClick={() =>
          start(async () => {
            setMessage(null)
            const res = await exportPerson(profileId)
            if (!res.ok || !res.json) return setMessage({ tone: "error", text: res.message ?? "That did not work." })
            const url = URL.createObjectURL(new Blob([res.json], { type: "application/json" }))
            const a = document.createElement("a")
            a.href = url
            a.download = fileName
            a.click()
            URL.revokeObjectURL(url)
            setMessage({ tone: "info", text: "Downloaded. Send it to the person securely, then delete your copy." })
          })
        }
      >
        Download their data
      </Button>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
    </div>
  )
}

export function RemoveForm({ profileId }: { profileId: string }) {
  const [reason, setReason] = useState("")
  const [confirm, setConfirm] = useState("")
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
          const res = await removePerson({ profileId, reason, confirm })
          setErrors(res.fieldErrors ?? {})
          if (res.message) setMessage({ tone: res.ok ? "info" : "error", text: res.message })
        })
      }}
    >
      <p>
        This clears their name, contact details, addresses, care notes, documents and photo, and closes their sign-in. Booking and payment
        records stay for 6 years for tax, without their details. It cannot be undone.
      </p>
      <Field id="remove-reason" label="Reason" hint="For example: request by email on 16 December 2026." error={errors.reason}>
        {(a) => <Textarea {...a} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <Field id="remove-confirm" label="Type REMOVE to confirm" error={errors.confirm}>
        {(a) => <Input {...a} className="max-w-48" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
      </Field>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Remove their details
      </Button>
    </form>
  )
}
