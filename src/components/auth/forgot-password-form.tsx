"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { BotCheck } from "@/components/auth/bot-check"
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validation/auth"
import { requestPasswordReset } from "@/app/(auth)/actions"

export function ForgotPasswordForm() {
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, requestPasswordReset)

  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="email" label="Email" error={form.formState.errors.email?.message}>
        {(a) => <Input {...a} type="email" autoComplete="email" inputMode="email" {...form.register("email")} />}
      </Field>
      <BotCheck trap={form.register("trap")} onToken={(t) => form.setValue("captchaToken", t)} resetKey={result} />
      <Button type="submit" size="full" loading={pending}>
        Email me a reset link
      </Button>
    </form>
  )
}
