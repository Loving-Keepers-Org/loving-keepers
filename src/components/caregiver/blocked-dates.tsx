"use client"

import { useTransition } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/ui/field"
import { DatePicker } from "@/components/ui/pickers"
import { useActionForm } from "@/hooks/use-action-form"
import { addBlockedDates, removeBlockedDates } from "@/app/caregiver/actions"
import { blockSchema, lagosToday, type BlockInput } from "@/lib/validation/caregiver"
import { addDays } from "@/lib/validation/quote"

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
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl bg-mist py-2 pr-1 pl-3">
              <span className="min-w-0">
                <span className="block font-bold">{b.starts_on === b.ends_on ? fmt(b.starts_on) : `${fmt(b.starts_on)} to ${fmt(b.ends_on)}`}</span>
                {b.reason && <span className="block truncate text-base text-muted-foreground">{b.reason}</span>}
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

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 border-t border-line pt-5">
        <p className="font-bold">Add days off</p>
        {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
        <div className="grid gap-4 [&>*]:min-w-0">
          <Field id="startsOn" label="First day off" error={errors.startsOn?.message}>
            {(a) => <Controller control={form.control} name="startsOn" render={({ field }) => <DatePicker {...a} value={field.value} onChange={field.onChange} min={today} max={addDays(today, 365)} />} />}
          </Field>
          <Field id="endsOn" label="Last day off" error={errors.endsOn?.message}>
            {(a) => <Controller control={form.control} name="endsOn" render={({ field }) => <DatePicker {...a} value={field.value} onChange={field.onChange} min={today} max={addDays(today, 365)} />} />}
          </Field>
        </div>
        <Field id="reason" label="Reason (optional)" hint="Only our team sees this.">
          {(a) => <Input {...a} maxLength={200} {...form.register("reason")} />}
        </Field>
        <Button type="submit" variant="outline" className="w-full" loading={pending}>
          Add days off
        </Button>
      </form>
    </div>
  )
}
