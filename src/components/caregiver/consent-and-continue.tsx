"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { FormMessage } from "@/components/ui/field"
import { giveCheckConsent } from "@/app/caregiver/actions"

export const CHECKS_WORDING =
  "I agree that Loving Keepers may check my identity, home address and references, and keep the results, to decide whether I can offer care through Loving Keepers."

export function ConsentAndContinue({ alreadyGiven, next }: { alreadyGiven: boolean; next: string }) {
  const router = useRouter()
  const [agreed, setAgreed] = useState(alreadyGiven)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <div className="flex flex-col gap-4">
      <CheckboxRow
        label={CHECKS_WORDING}
        checked={agreed}
        disabled={alreadyGiven}
        onChange={(e) => setAgreed(e.target.checked)}
      />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        type="button"
        size="full"
        loading={pending}
        onClick={() => {
          if (!agreed) return setError("Tick the box to agree to the checks. We cannot approve anyone without them.")
          setError(null)
          start(async () => {
            const res = await giveCheckConsent()
            if (!res.ok) return setError(res.message ?? "We could not save that.")
            router.push(next)
          })
        }}
      >
        Save and continue
      </Button>
    </div>
  )
}
