"use client"

import { useState, useTransition } from "react"
import { openArea, notifyFamilies } from "@/app/admin/areas/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Dropdown } from "@/components/ui/pickers"
import type { ActionResult } from "@/lib/validation/auth"

function useAction() {
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<ActionResult>) => start(async () => setResult(await fn()))
  return { result, pending, run }
}

function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null
  return <FormMessage tone={result.ok ? "info" : "error"}>{result.message ?? (result.ok ? "Done." : "That did not save. Try again.")}</FormMessage>
}

export function OpenAreaButton({ areaId, name }: { areaId: string; name: string }) {
  const { result, pending, run } = useAction()
  const [confirming, setConfirming] = useState(false)
  if (result?.ok) return <Result result={result} />
  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span>Families will be able to book in {name}. Open it?</span>
          <Button type="button" loading={pending} onClick={() => run(() => openArea(areaId))}>
            Yes, open {name}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" className="self-start" onClick={() => setConfirming(true)}>
          Open to families
        </Button>
      )}
      <Result result={result} />
    </div>
  )
}

export type WaitingFamily = { id: string; name: string; email: string; area: string; service: string | null; joined: string; likely: Record<string, boolean> }

/** Waiting families in one state, with a way to email the chosen ones about an open area. */
export function FamilyNotifier({ areas, families }: { areas: { id: string; name: string }[]; families: WaitingFamily[] }) {
  const [areaId, setAreaId] = useState(areas[0]?.id ?? "")
  const pick = (id: string) => new Set(families.filter((f) => f.likely[id]).map((f) => f.id))
  const [chosen, setChosen] = useState<Set<string>>(() => pick(areas[0]?.id ?? ""))
  const { result, pending, run } = useAction()

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col">
        {families.map((f) => (
          <li key={f.id}>
            {areas.length ? (
              <CheckboxRow
                checked={chosen.has(f.id)}
                onChange={(e) =>
                  setChosen((s) => {
                    const next = new Set(s)
                    if (e.target.checked) next.add(f.id)
                    else next.delete(f.id)
                    return next
                  })
                }
                label={`${f.name}, ${f.area}`}
                description={`${f.email}${f.service ? ` · ${f.service}` : ""} · joined ${f.joined}`}
              />
            ) : (
              <p className="px-2 py-2.5">
                <span className="font-bold">{f.name}</span>, {f.area}
                <span className="block text-base text-muted-foreground">
                  {f.email}
                  {f.service ? ` · ${f.service}` : ""} · joined {f.joined}
                </span>
              </p>
            )}
          </li>
        ))}
      </ul>
      {areas.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          {areas.length > 1 && (
            <div className="min-w-56">
              <Field id={`notify-area-${areas[0].id}`} label="Open area">
                {(a) => (
                  <Dropdown
                    {...a}
                    value={areaId}
                    onChange={(v) => {
                      setAreaId(v)
                      setChosen(pick(v))
                    }}
                    options={areas.map((ar) => ({ value: ar.id, label: ar.name }))}
                  />
                )}
              </Field>
            </div>
          )}
          <Button type="button" variant="outline" loading={pending} disabled={!chosen.size} onClick={() => run(() => notifyFamilies(areaId, [...chosen]))}>
            Email {chosen.size} {chosen.size === 1 ? "family" : "families"} about {areas.find((a) => a.id === areaId)?.name}
          </Button>
        </div>
      )}
      <Result result={result} />
    </div>
  )
}
