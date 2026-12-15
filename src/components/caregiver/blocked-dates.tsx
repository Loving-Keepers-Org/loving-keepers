"use client"

import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { addBlockedDates, removeBlockedDates } from "@/app/caregiver/actions"
import { blockSchema, lagosToday, type BlockInput } from "@/lib/validation/caregiver"

const fmt = (d: string) =>
  new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d))

export function BlockedDates({ blocks }: { blocks: { id: string; starts_on: string; ends_on: string; reason: string }[] }) {
  const today = lagosToday()
  const form = useForm<BlockInput>({
    resolver: zodResolver(blockSchema),
    defaultValues: { startsOn: today, endsOn: today, reason: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (values) => {
    const res = await addBlockedDates(values)
    if (res.ok) form.reset({ startsOn: today, endsOn: today, reason: "" })
    return res
  })
  const [removing, startRemoving] = useTransition()
  const errors = form.formState.errors

  return (
    <div className="flex flex-col gap-6">
      {blocks.length ? (
        <ul className="flex flex-col gap-2">
          {blocks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-mist px-3 py-2">
              <span>
                {b.starts_on === b.ends_on ? fmt(b.starts_on) : `${fmt(b.starts_on)} to ${fmt(b.ends_on)}`}
                {b.reason && <span className="text-muted-foreground"> · {b.reason}</span>}
              </span>
              <Button
                type="button"
                variant="link"
                disabled={removing}
                onClick={() => startRemoving(async () => void (await removeBlockedDates(b.id)))}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No days off added. Add days you cannot work, such as travel or exams.</p>
      )}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
        <div className="flex flex-wrap gap-4">
          <Field id="startsOn" label="First day off" error={errors.startsOn?.message}>
            {(a) => <Input {...a} type="date" min={today} {...form.register("startsOn")} />}
          </Field>
          <Field id="endsOn" label="Last day off" error={errors.endsOn?.message}>
            {(a) => <Input {...a} type="date" min={today} {...form.register("endsOn")} />}
          </Field>
        </div>
        <Field id="reason" label="Reason (optional)" hint="Only coordinators see this.">
          {(a) => <Input {...a} maxLength={200} {...form.register("reason")} />}
        </Field>
        <Button type="submit" variant="outline" className="self-start" loading={pending}>
          Add days off
        </Button>
      </form>
    </div>
  )
}
