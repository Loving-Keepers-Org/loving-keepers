"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { checkIn, checkOut } from "@/app/caregiver/shift-actions"
import { getPosition } from "./location"

const LOCATION_NOTE = "Your phone asks to share your location. It is saved with the time so the family and coordinator know you arrived."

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

export function CheckOutForm({ visitId }: { visitId: string }) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Field id={`note-${visitId}`} label="Note for the family (optional)" hint="For example: what you did, how they were, anything to follow up.">
        {(a) => <Textarea {...a} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <Button
        type="button"
        loading={pending}
        className="self-start"
        onClick={() =>
          start(async () => {
            setError(null)
            const pos = await getPosition()
            const res = await checkOut(visitId, pos?.lat ?? null, pos?.lng ?? null, note)
            if (!res.ok) setError(res.message ?? "That did not go through. Try again.")
          })
        }
      >
        Check out
      </Button>
    </div>
  )
}
