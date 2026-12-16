"use client"

import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { BotCheck } from "@/components/auth/bot-check"
import { PASSWORD_MIN, signUpSchema, type SignUpInput } from "@/lib/validation/auth"
import { signUp } from "@/app/(auth)/actions"

// Where families and caregivers most often live; "Other" covers the rest.
const COUNTRIES: [string, string][] = [
  ["NG", "Nigeria"],
  ["GB", "United Kingdom"],
  ["US", "United States"],
  ["CA", "Canada"],
  ["IE", "Ireland"],
  ["DE", "Germany"],
  ["NL", "Netherlands"],
  ["AE", "United Arab Emirates"],
  ["ZA", "South Africa"],
  ["GH", "Ghana"],
  ["AU", "Australia"],
  ["ZZ", "Somewhere else"],
]

export function SignUpForm({ role }: { role: "family" | "caregiver" }) {
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { role, fullName: "", email: "", phone: "", country: "NG", password: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, signUp)
  const errors = form.formState.errors

  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <input type="hidden" {...form.register("role")} />
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}

      <Field id="fullName" label="Full name" error={errors.fullName?.message}>
        {(a) => <Input {...a} autoComplete="name" {...form.register("fullName")} />}
      </Field>
      <Field id="email" label="Email" error={errors.email?.message}>
        {(a) => <Input {...a} type="email" autoComplete="email" inputMode="email" {...form.register("email")} />}
      </Field>
      <Field
        id="phone"
        label="Mobile number"
        hint="Coordinators use it to reach you about bookings. Outside Nigeria, start with + and your country code."
        error={errors.phone?.message}
      >
        {(a) => <Input {...a} type="tel" autoComplete="tel" inputMode="tel" {...form.register("phone")} />}
      </Field>
      <Field id="country" label="Country you live in" error={errors.country?.message}>
        {(a) => (
          <Select {...a} autoComplete="country" {...form.register("country")}>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="password" label="Password" hint={`At least ${PASSWORD_MIN} characters.`} error={errors.password?.message}>
        {(a) => <Input {...a} type="password" autoComplete="new-password" {...form.register("password")} />}
      </Field>

      <p className="text-base text-muted-foreground">
        By creating an account you agree to our <Link className="underline" href="/terms">terms</Link> and{" "}
        <Link className="underline" href="/privacy">privacy notice</Link>.
      </p>
      <BotCheck trap={form.register("trap")} onToken={(t) => form.setValue("captchaToken", t)} resetKey={result} />
      <Button type="submit" size="full" loading={pending}>
        {role === "caregiver" ? "Create caregiver account" : "Create family account"}
      </Button>
    </form>
  )
}
