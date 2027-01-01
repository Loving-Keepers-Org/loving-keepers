"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { archiveRecipient, cancelRequest } from "@/app/account/actions"

/** Asks once more before cancelling, because a cancelled request cannot be reopened. */
export function CancelRequest({ id }: { id: string }) {
  const [asking, setAsking] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  if (!asking)
    return (
      <Button type="button" variant="outline" onClick={() => setAsking(true)}>
        Cancel this request
      </Button>
    )
  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby="cancel-q">
      <p id="cancel-q" className="font-bold">
        Cancel this request? You have not paid anything, so nothing is charged.
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await cancelRequest(id)
              if (res.ok) setAsking(false)
              else setError(res.message ?? "That did not work. Try again.")
            })
          }
        >
          Yes, cancel it
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
          Keep it
        </Button>
      </div>
    </div>
  )
}

export function ArchiveRecipient({ id, name }: { id: string; name: string }) {
  const [asking, setAsking] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  if (!asking)
    return (
      <Button type="button" variant="link" onClick={() => setAsking(true)}>
        Remove {name} from your account
      </Button>
    )
  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby="archive-q">
      <p id="archive-q" className="font-bold">
        Remove {name}? Past requests stay in your records, and their care circle is closed.
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await archiveRecipient(id)
              if (res && !res.ok) setError(res.message ?? "That did not work. Try again.")
            })
          }
        >
          Yes, remove
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
          Keep
        </Button>
      </div>
    </div>
  )
}
