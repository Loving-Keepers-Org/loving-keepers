import * as React from "react"
import { Label } from "./label"

// Label above the field, hint and error tied to it with aria-describedby.
export function Field({
  id,
  label,
  hint,
  error,
  aligned,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  /** Inside a FieldRow: label, hint, input and error each share a row with the field beside it, so the inputs line up. */
  aligned?: boolean
  children: (aria: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode
}) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined
  return (
    <div className={aligned ? "flex flex-col gap-1.5 sm:row-span-4 sm:grid sm:grid-rows-subgrid sm:[&>*]:min-w-0" : "flex flex-col gap-1.5"}>
      <Label htmlFor={id}>{label}</Label>
      {hint ? (
        <p id={hintId} className="text-base text-muted-foreground">
          {hint}
        </p>
      ) : (
        aligned && <span aria-hidden className="hidden sm:block" />
      )}
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={errorId} className="text-base font-bold text-destructive">
          {error}
        </p>
      ) : (
        aligned && <span aria-hidden className="hidden sm:block" />
      )}
    </div>
  )
}

/** Two aligned Fields side by side from the sm breakpoint, stacked below it. */
export function FieldRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-5 sm:grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-1.5 [&>*]:min-w-0">{children}</div>
}

export function FormMessage({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "rounded-md bg-surface p-3 text-base font-bold text-destructive ring-1 ring-destructive"
          : "rounded-md bg-mist p-3 text-base text-foreground"
      }
    >
      {children}
    </p>
  )
}
