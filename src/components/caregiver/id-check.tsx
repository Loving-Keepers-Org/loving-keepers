"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { startIdCheck } from "@/app/caregiver/id-check-actions"

/** Opens Didit's page in this tab. Didit sends the applicant back to their dashboard when done. */
export function IdCheckButton({ label }: { label: string }) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-3">
      {message && <FormMessage tone="error">{message}</FormMessage>}
      <Button
        type="button"
        className="self-start"
        loading={pending}
        onClick={() =>
          start(async () => {
            setMessage(null)
            const res = await startIdCheck()
            if (res.ok) window.location.assign(res.url)
            else setMessage(res.message)
          })
        }
      >
        {label}
      </Button>
    </div>
  )
}
