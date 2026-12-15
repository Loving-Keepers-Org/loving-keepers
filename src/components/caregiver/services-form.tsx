"use client"

import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { saveServices } from "@/app/caregiver/actions"
import { z } from "zod"
import { TRAVEL_RADII_KM, servicesSchema, type ServicesInput } from "@/lib/validation/caregiver"

type Service = { code: string; name: string; description: string; status?: "pending" | "approved" | "rejected" }

const STATUS_TEXT = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" }

export function ServicesForm({
  services,
  travelRadiusKm,
  next,
}: {
  services: Service[]
  travelRadiusKm: number
  next: string
}) {
  const router = useRouter()
  // Decided services are shown switched off (the browser leaves them out), so add them back here.
  const decided = services.filter((s) => s.status === "approved").map((s) => s.code)
  const schema = decided.length ? servicesSchema.extend({ serviceCodes: z.array(z.string()) }) : servicesSchema
  const form = useForm<ServicesInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      serviceCodes: services.filter((s) => s.status && s.status !== "rejected").map((s) => s.code),
      travelRadiusKm: String(travelRadiusKm),
    },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (values) => {
    const res = await saveServices({ ...values, serviceCodes: [...(values.serviceCodes ?? []), ...decided] })
    if (res.ok) router.push(next)
    return res
  })
  const errors = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-bold">Services you can offer</legend>
        <p className="mb-2 text-base text-muted-foreground">
          A coordinator approves each service separately. Families can only book you for approved services.
        </p>
        {services.map((s) => (
          <CheckboxRow
            key={s.code}
            value={s.code}
            // Approved and rejected services are decided; only coordinators change them.
            disabled={s.status === "approved" || s.status === "rejected"}
            label={
              <>
                <span className="font-bold">{s.name}</span>
                {s.status && <span className="text-muted-foreground"> · {STATUS_TEXT[s.status]}</span>}
              </>
            }
            description={s.description}
            {...form.register("serviceCodes")}
          />
        ))}
        {errors.serviceCodes && <p className="font-bold text-destructive">{errors.serviceCodes.message}</p>}
      </fieldset>

      <Field
        id="travelRadiusKm"
        label="How far you can travel from home"
        hint="Measured from the centre of your home area."
        error={errors.travelRadiusKm?.message}
      >
        {(a) => (
          <Select {...a} className="max-w-xs" {...form.register("travelRadiusKm")}>
            {TRAVEL_RADII_KM.map((km) => (
              <option key={km} value={km}>
                Up to {km} km
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Button type="submit" size="full" loading={pending}>
        Save and continue
      </Button>
    </form>
  )
}
