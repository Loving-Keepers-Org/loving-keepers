"use client"

import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { PasswordStrength } from "@/components/ui/password-strength"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { CountryAndPhone } from "@/components/auth/country-and-phone"
import { BotCheck } from "@/components/auth/bot-check"
import { signUpSchema, type SignUpInput } from "@/lib/validation/auth"
import { signUp } from "@/app/(auth)/actions"

export function SignUpForm({ role, next }: { role: "family" | "caregiver"; next?: string }) {
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { role, fullName: "", email: "", phone: "", country: "NG", password: "", next },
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
      <CountryAndPhone
        country={form.watch("country")}
        phone={form.watch("phone")}
        onCountry={(v) => form.setValue("country", v, { shouldValidate: form.formState.isSubmitted })}
        onPhone={(v) => form.setValue("phone", v, { shouldValidate: form.formState.isSubmitted })}
        errors={{ country: errors.country?.message, phone: errors.phone?.message }}
      />
      <div className="flex flex-col gap-2">
        <Field id="password" label="Create a password" hint="One you do not use anywhere else." error={errors.password?.message}>
          {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("password")} />}
        </Field>
        <PasswordStrength value={form.watch("password") ?? ""} />
      </div>

      <p className="text-base text-muted-foreground">
        By creating an account you agree to our <Link className="underline" href="/terms">terms</Link> and{" "}
        <Link className="underline" href="/privacy">privacy notice</Link>.
      </p>
      <BotCheck trap={form.register("trap")} onToken={(t) => form.setValue("captchaToken", t)} resetKey={result} />
      <Button type="submit" size="full" loading={pending}>
        {role === "caregiver" ? "Create caregiver account" : "Create my account"}
      </Button>
    </form>
  )
}
