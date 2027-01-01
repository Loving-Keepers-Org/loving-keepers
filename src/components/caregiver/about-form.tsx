"use client"

import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DateOfBirthPicker } from "@/components/ui/pickers"
import { Select } from "@/components/ui/select"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { LocationFields } from "@/components/ui/location-fields"
import type { AreaOption } from "@/lib/area-options"
import { useActionForm } from "@/hooks/use-action-form"
import { saveAbout } from "@/app/caregiver/actions"
import { AGE_BANDS, AGE_BAND_LABEL, LANGUAGES, aboutSchema, type AboutInput } from "@/lib/validation/caregiver"

export function AboutForm({
  defaults,
  areas,
  next,
}: {
  defaults: AboutInput
  areas: AreaOption[]
  next: string
}) {
  const router = useRouter()
  const otherLanguages = (defaults.languages ?? []).filter((l) => !(LANGUAGES as readonly string[]).includes(l))
  const form = useForm<AboutInput & { otherLanguage?: string }>({
    resolver: zodResolver(aboutSchema),
    defaultValues: {
      ...defaults,
      languages: (defaults.languages ?? []).filter((l) => (LANGUAGES as readonly string[]).includes(l)),
      otherLanguage: otherLanguages.join(", "),
    },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (values) => {
    const extra = (values.otherLanguage ?? "")
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean)
    const res = await saveAbout({ ...values, languages: [...values.languages, ...extra] })
    if (res.ok) router.push(next)
    return res
  })
  const errors = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}

      <Field id="fullName" label="Full name" hint="As it appears on your ID." error={errors.fullName?.message}>
        {(a) => <Input {...a} autoComplete="name" {...form.register("fullName")} />}
      </Field>
      <Controller control={form.control} name="dateOfBirth" render={({ field }) => <DateOfBirthPicker id="dateOfBirth" value={field.value ?? ""} onChange={field.onChange} error={errors.dateOfBirth?.message} />} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-bold">Where you live</legend>
        <Controller
          control={form.control}
          name="homeAreaId"
          render={({ field }) => (
            <LocationFields
              idPrefix="home-"
              areas={areas}
              map={false}
              areaId={field.value}
              onAreaChange={field.onChange}
              errors={{ areaId: errors.homeAreaId?.message }}
              lgaHint="We offer you care near home. Your street address is not needed."
            />
          )}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-bold">Languages you speak</legend>
        {LANGUAGES.map((l) => (
          <CheckboxRow key={l} label={l} value={l} {...form.register("languages")} />
        ))}
        <div className="mt-2">
          <Field id="otherLanguage" label="Other languages" hint="Separate them with commas.">
            {(a) => <Input {...a} {...form.register("otherLanguage")} />}
          </Field>
        </div>
        {errors.languages && <p className="font-bold text-destructive">{errors.languages.message}</p>}
      </fieldset>

      <Field id="yearsExperience" label="Years of paid caring experience" error={errors.yearsExperience?.message}>
        {(a) => (
          <Select {...a} className="max-w-xs" {...form.register("yearsExperience")}>
            <option value="0">Less than a year</option>
            {Array.from({ length: 29 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "year" : "years"}
              </option>
            ))}
            <option value="30">30 years or more</option>
          </Select>
        )}
      </Field>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-bold">Who you have cared for</legend>
        {AGE_BANDS.map((band) => (
          <CheckboxRow key={band} label={AGE_BAND_LABEL[band]} value={band} {...form.register("ageGroups")} />
        ))}
        {errors.ageGroups && <p className="font-bold text-destructive">{errors.ageGroups.message}</p>}
      </fieldset>

      <Field
        id="bio"
        label="About your experience"
        hint="A few sentences families will read: who you have cared for and what you are good at."
        error={errors.bio?.message}
      >
        {(a) => (
          <textarea
            {...a}
            rows={5}
            className="w-full rounded-md border border-input bg-surface px-3 py-2 text-base hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive"
            {...form.register("bio")}
          />
        )}
      </Field>

      <Button type="submit" size="full" loading={pending}>
        Save and continue
      </Button>
    </form>
  )
}
