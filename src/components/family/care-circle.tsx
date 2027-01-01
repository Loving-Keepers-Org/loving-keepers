"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useActionForm } from "@/hooks/use-action-form"
import { acceptCircle, inviteContact, leaveCircle, updateContact } from "@/app/account/actions"
import { contactSchema, type ContactInput } from "@/lib/validation/family"

export type CircleMember = {
  id: string
  label: string
  canManage: boolean
  joined: boolean
}

/** The family's view: who is in this person's care circle, with controls and an invite form. */
export function CareCircle({ recipientId, members, canInvite }: { recipientId: string; members: CircleMember[]; canInvite: boolean }) {
  const form = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    defaultValues: { email: "", phone: "", canManage: false, confirm: false as unknown as true },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (v) => {
    const res = await inviteContact(recipientId, v)
    if (res.ok) form.reset()
    return res
  })
  const [busy, startBusy] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const e = form.formState.errors

  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
    setError(null)
    startBusy(async () => {
      const res = await fn()
      if (!res.ok) setError(res.message ?? "That did not work. Try again.")
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {members.length === 0 ? (
        <p className="text-muted-foreground">No one else yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li key={m.id} className="flex flex-col gap-2 rounded-md bg-mist px-3 py-3">
              <span className="flex flex-col">
                <span className="font-bold break-all">{m.label}</span>
                <span className="text-base text-muted-foreground">
                  {m.joined ? "Joined" : "Invited, not joined yet"} ·{" "}
                  {m.canManage ? "Can request and manage care" : "Sees updates only"}
                </span>
              </span>
              <span className="flex flex-wrap gap-x-5">
                <Button
                  type="button"
                  variant="link"
                  disabled={busy}
                  onClick={() => run(() => updateContact(m.id, { canManage: !m.canManage }))}
                >
                  {m.canManage ? "Make updates only" : "Let them request care"}
                </Button>
                <Button type="button" variant="link" disabled={busy} onClick={() => run(() => updateContact(m.id, { remove: true }))}>
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {canInvite ? (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <h3 className="text-lg">Add someone</h3>
          {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
          {result?.ok && <FormMessage tone="info">Added. They will see the invitation when they sign up or log in with that email address.</FormMessage>}
          <Field id="circleEmail" label="Their email address" error={e.email?.message}>
            {(a) => <Input {...a} type="email" autoComplete="off" {...form.register("email")} />}
          </Field>
          <Field id="circlePhone" label="Their mobile number (optional)" error={e.phone?.message}>
            {(a) => <Input {...a} type="tel" inputMode="tel" autoComplete="off" {...form.register("phone")} />}
          </Field>
          <CheckboxRow
            label="Let them request and cancel care for this person"
            description="Otherwise they only see updates."
            {...form.register("canManage")}
          />
          <div>
            <CheckboxRow
              label="This person agreed to be added, and I am allowed to share care updates with them."
              aria-invalid={e.confirm ? true : undefined}
              aria-describedby={e.confirm ? "circleConfirm-error" : undefined}
              {...form.register("confirm")}
            />
            {e.confirm && (
              <p id="circleConfirm-error" className="px-2 text-base font-bold text-destructive">
                {e.confirm.message}
              </p>
            )}
          </div>
          <Button type="submit" variant="outline" className="self-start" loading={pending}>
            Add to care circle
          </Button>
        </form>
      ) : (
        <p className="text-muted-foreground">Record consent above before adding anyone.</p>
      )}
    </div>
  )
}

export type SharedCircle = {
  id: string
  recipientName: string
  familyName: string
  canManage: boolean
  accepted: boolean
}

/** The other side: circles someone else added you to. */
export function SharedCircles({ circles }: { circles: SharedCircle[] }) {
  const [busy, startBusy] = useTransition()
  const [error, setError] = useState<string | null>(null)
  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
    setError(null)
    startBusy(async () => {
      const res = await fn()
      if (!res.ok) setError(res.message ?? "That did not work. Try again.")
    })
  }
  return (
    <div className="flex flex-col gap-3">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <ul className="flex flex-col gap-2">
        {circles.map((c) => (
          <li key={c.id} className="flex flex-col gap-2 rounded-md bg-mist px-3 py-3">
            <span>
              <span className="font-bold">{c.recipientName}</span>, added by {c.familyName}.{" "}
              <span className="text-muted-foreground">
                {c.canManage ? "You can request and manage care." : "You see updates only."}
              </span>
            </span>
            <span className="flex flex-wrap gap-x-5">
              {!c.accepted && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => acceptCircle(c.id))}>
                  Join
                </Button>
              )}
              <Button type="button" variant="link" disabled={busy} onClick={() => run(() => leaveCircle(c.id))}>
                {c.accepted ? "Leave" : "Decline"}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
