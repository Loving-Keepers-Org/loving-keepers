"use client"

import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { BotCheck } from "@/components/auth/bot-check"
import { logInSchema, type LogInInput } from "@/lib/validation/auth"
import { logIn } from "@/app/(auth)/actions"

export function LogInForm({ next }: { next?: string }) {
  const form = useForm<LogInInput>({
    resolver: zodResolver(logInSchema),
    defaultValues: { email: "", password: "", next },
  })
  const { pending, result, onSubmit } = useActionForm(form, logIn)
  const errors = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="email" label="Email" error={errors.email?.message}>
        {(a) => <Input {...a} type="email" autoComplete="email" inputMode="email" {...form.register("email")} />}
      </Field>
      <Field id="password" label="Password" error={errors.password?.message}>
        {(a) => <PasswordInput {...a} autoComplete="current-password" {...form.register("password")} />}
      </Field>
      <Link href="/forgot-password" className="inline-flex min-h-11 items-center self-start underline underline-offset-4">
        Forgot your password?
      </Link>
      <BotCheck trap={form.register("trap")} onToken={(t) => form.setValue("captchaToken", t)} resetKey={result} />
      <Button type="submit" size="full" loading={pending}>
        Log in
      </Button>
    </form>
  )
}
