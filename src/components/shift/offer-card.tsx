"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { ReasonPicker } from "@/components/ui/chips"
import { answerOffer } from "@/app/caregiver/shift-actions"

/** Accept, or decline with a reason. Answers cannot be changed in the app; an admin can. */
export function OfferAnswer({ offerId }: { offerId: string }) {
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function answer(accept: boolean) {
    start(async () => {
      setError(null)
      setReasonError(null)
      const res = await answerOffer(offerId, accept, reason)
      if (!res.ok) {
        setReasonError(res.fieldErrors?.reason ?? null)
        if (res.message) setError(res.message)
      }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {declining ? (
        <>
          <ReasonPicker
            id={`reason-${offerId}`}
            legend="Why can you not take it?"
            reasons={["I'm not free then", "It's too far for me", "It's not care I can give", "Something else"]}
            onChange={setReason}
            error={reasonError ?? undefined}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" loading={pending} onClick={() => answer(false)}>
              Decline this offer
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setDeclining(false)}>
              Back
            </Button>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-[2fr_1fr] gap-3 sm:flex">
          <Button type="button" className="min-h-12 text-lg sm:px-10" loading={pending} onClick={() => answer(true)}>
            Accept
          </Button>
          <Button type="button" className="min-h-12 text-lg" variant="outline" disabled={pending} onClick={() => setDeclining(true)}>
            Decline
          </Button>
        </div>
      )}
    </div>
  )
}
