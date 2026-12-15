"use client"

import { useTransition, useState } from "react"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { submitApplication } from "@/app/caregiver/actions"

export function SubmitApplication({ disabled }: { disabled: boolean }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-3">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        size="full"
        disabled={disabled}
        loading={pending}
        onClick={() =>
          start(async () => {
            const res = await submitApplication()
            if (res && !res.ok) setError(res.message ?? "We could not send your application.")
          })
        }
      >
        Send my application
      </Button>
    </div>
  )
}
