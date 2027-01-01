"use client"

import { useState, useTransition } from "react"
import { setAreaState } from "@/app/admin/areas/actions"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import type { ActionResult } from "@/lib/validation/auth"

type To = "open" | "pause" | "auto"

const ASK: Record<To, (name: string) => string> = {
  open: (n) => `Families will be able to request care in ${n}, and those waiting there will be emailed. Open it?`,
  pause: (n) => `${n} will take no new requests (bookings already made carry on). Pause it?`,
  auto: (n) => `${n} will open by itself once it has enough approved caregivers. Carry on?`,
}
const LABEL: Record<To, string> = { open: "Open now", pause: "Pause", auto: "Let it open by itself" }

/** The admin's buttons for one LGA, each with a confirm step. */
export function AreaActions({ areaId, name, stage }: { areaId: string; name: string; stage: "open" | "paused" | "closed" }) {
  const [asking, setAsking] = useState<To | null>(null)
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const choices: To[] = stage === "open" ? ["pause"] : stage === "paused" ? ["open", "auto"] : ["open", "pause"]

  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>
  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <div className="flex flex-wrap items-center gap-3">
          <span>{ASK[asking](name)}</span>
          <Button
            type="button"
            variant={asking === "pause" ? "outline" : "default"}
            loading={pending}
            onClick={() => start(async () => setResult(await setAreaState(areaId, asking)))}
          >
            Yes, {LABEL[asking].toLowerCase()}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {choices.map((to) => (
            <Button key={to} type="button" variant={to === "open" ? "default" : "outline"} onClick={() => setAsking(to)}>
              {LABEL[to]}
            </Button>
          ))}
        </div>
      )}
      {result && !result.ok && <FormMessage tone="error">{result.message ?? "That did not save. Try again."}</FormMessage>}
    </div>
  )
}
