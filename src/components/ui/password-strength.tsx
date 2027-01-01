"use client"

import { Check, Circle } from "lucide-react"
import { cn } from "cn"
import { PASSWORD_RULES, STRENGTH_LABEL, passwordStrength } from "@/lib/validation/password"

const BAR = ["", "bg-destructive", "bg-[#d99a2b]", "bg-accent", "bg-accent"] as const
const TEXT = ["", "text-destructive", "text-foreground", "text-accent", "text-accent"] as const

/** Under a new-password box: a strength meter and the rules, ticked off as they are met. */
export function PasswordStrength({ value, id }: { value: string; id?: string }) {
  const level = passwordStrength(value)
  return (
    <div id={id} className="@container flex flex-col gap-2.5 rounded-xl bg-mist p-3.5">
      <div className="flex items-center gap-3">
        <div aria-hidden className="grid flex-1 grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 rounded-full transition-colors", i <= level ? BAR[level] : "bg-line")} />
          ))}
        </div>
        <p aria-live="polite" className={cn("min-w-16 text-right text-sm font-bold", TEXT[level])}>
          {level ? STRENGTH_LABEL[level] : <span className="text-muted-foreground">Strength</span>}
        </p>
      </div>
      <ul className="grid gap-x-4 gap-y-1 text-base @md:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value)
          return (
            <li key={r.id} className={cn("flex items-center gap-2", ok ? "text-foreground" : "text-muted-foreground")}>
              {ok ? (
                <span aria-hidden className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-accent text-white">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              ) : (
                <Circle aria-hidden className="size-4.5 shrink-0" />
              )}
              <span>
                <span className="sr-only">{ok ? "Done: " : "Still needed: "}</span>
                {r.label}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Under "Type it again": says whether the two match, once something is typed. */
export function ConfirmMatch({ password, confirm }: { password?: string; confirm?: string }) {
  if (!confirm) return null
  const ok = password === confirm
  return (
    <p aria-live="polite" className={cn("-mt-3 flex items-center gap-2 text-base", ok ? "text-accent" : "text-muted-foreground")}>
      {ok ? <Check aria-hidden className="size-4.5" strokeWidth={3} /> : <Circle aria-hidden className="size-4.5" />}
      {ok ? "The passwords match" : "The passwords do not match yet"}
    </p>
  )
}
