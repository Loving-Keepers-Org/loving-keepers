"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { ConfirmMatch, PasswordStrength } from "@/components/ui/password-strength"
import { Field, FormMessage } from "@/components/ui/field"
import { VerifyPhoneForm } from "@/components/auth/verify-phone-form"
import { useActionForm } from "@/hooks/use-action-form"
import { emailChangeSchema, nameSchema, resetPasswordSchema, type ActionResult, type EmailChangeInput, type NameInput, type ResetPasswordInput } from "@/lib/validation/auth"
import { changeEmail, changePassword, confirmPhoneChange, updateName } from "@/app/(auth)/actions"

// The forms on the account settings page. Each saves on its own and says what happened.

function Message({ result }: { result: ActionResult | null }) {
  if (!result?.message) return null
  return <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>
}

/** A row that shows the current value and opens its form in place. */
function Editable({ label, value, open, onOpen, children }: { label: string; value: React.ReactNode; open: boolean; onOpen: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-wide text-muted-foreground uppercase">{label}</p>
          <div className="mt-0.5 break-words">{value}</div>
        </div>
        {!open && (
          <Button type="button" variant="outline" onClick={onOpen} className="shrink-0">
            Change
          </Button>
        )}
      </div>
      {open && children}
    </div>
  )
}

export function NameRow({ name }: { name: string }) {
  const [open, setOpen] = useState(false)
  const form = useForm<NameInput>({ resolver: zodResolver(nameSchema), defaultValues: { fullName: name } })
  const { pending, result, onSubmit } = useActionForm(form, async (v) => {
    const res = await updateName(v)
    if (res.ok) setOpen(false)
    return res
  })
  return (
    <>
      <Editable label="Full name" value={name} open={open} onOpen={() => setOpen(true)}>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <Field id="fullName" label="Your full name" error={form.formState.errors.fullName?.message}>
            {(a) => <Input {...a} autoComplete="name" {...form.register("fullName")} />}
          </Field>
          <Actions pending={pending} onCancel={() => { form.reset({ fullName: name }); setOpen(false) }} />
        </form>
      </Editable>
      {!open && result?.ok && <Message result={result} />}
      {open && <Message result={result?.ok ? null : result} />}
    </>
  )
}

export function EmailRow({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const form = useForm<EmailChangeInput>({ resolver: zodResolver(emailChangeSchema), defaultValues: { email: "" } })
  const { pending, result, onSubmit } = useActionForm(form, changeEmail)
  return (
    <Editable label="Email" value={email || "None"} open={open} onOpen={() => setOpen(true)}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Message result={result} />
        {!result?.ok && (
          <>
            <Field id="email" label="New email address" hint="We email a link to it. Your email changes once you open the link." error={form.formState.errors.email?.message}>
              {(a) => <Input {...a} type="email" autoComplete="email" {...form.register("email")} />}
            </Field>
            <Actions pending={pending} label="Send the link" onCancel={() => { form.reset(); setOpen(false) }} />
          </>
        )}
      </form>
    </Editable>
  )
}

export function PhoneRow({ phone, verified }: { phone: string | null; verified: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Editable
      label="Mobile number"
      value={
        <span className="flex flex-wrap items-center gap-2">
          {phone || "None"}
          {phone && <span className={verified ? "rounded-full bg-tint-sky px-2 py-0.5 text-sm font-bold" : "rounded-full bg-tint-marigold px-2 py-0.5 text-sm font-bold"}>{verified ? "Verified" : "Not verified"}</span>}
        </span>
      }
      open={open}
      onOpen={() => setOpen(true)}
    >
      <div className="rounded-xl bg-mist p-4">
        <VerifyPhoneForm initialPhone={phone ?? ""} verify={confirmPhoneChange} submitLabel="Save this number" compact />
        <Button type="button" variant="link" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Editable>
  )
}

export function PasswordRow() {
  const [open, setOpen] = useState(false)
  const form = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: "", confirm: "" } })
  const { pending, result, onSubmit } = useActionForm(form, async (v) => {
    const res = await changePassword(v)
    if (res.ok) {
      form.reset()
      setOpen(false)
    }
    return res
  })
  return (
    <>
      <Editable label="Password" value={<span aria-label="Hidden">••••••••••</span>} open={open} onOpen={() => setOpen(true)}>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <Message result={result?.ok ? null : result} />
          <div className="flex flex-col gap-2">
            <Field id="password" label="New password" hint="If you signed up with Google, this adds a password too." error={form.formState.errors.password?.message}>
              {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("password")} />}
            </Field>
            <PasswordStrength value={form.watch("password") ?? ""} />
          </div>
          <Field id="confirm" label="Type it again" error={form.formState.errors.confirm?.message}>
            {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("confirm")} />}
          </Field>
          <ConfirmMatch password={form.watch("password")} confirm={form.watch("confirm")} />
          <Actions pending={pending} label="Save new password" onCancel={() => { form.reset(); setOpen(false) }} />
        </form>
      </Editable>
      {!open && result?.ok && <Message result={result} />}
    </>
  )
}

function Actions({ pending, label = "Save", onCancel }: { pending: boolean; label?: string; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" loading={pending}>
        {label}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  )
}
