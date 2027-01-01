import * as React from "react"
import { Label } from "./label"

// The label sits inside the box and moves to its top edge once someone types (see .float-field in
// globals.css). The hint and the error go under the box, tied to it with aria-describedby.
export function Field({
  id,
  label,
  hint,
  error,
  aligned,
  float = "auto",
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  /** Inside a FieldRow: box, hint and error each share a row with the field beside it, so the boxes line up. */
  aligned?: boolean
  /** "auto": the label sits in an empty box and moves up when typing. "fixed": always at the top of the box
   *  (boxes that show something on their left, like a phone number's country code). "outside": a heading above,
   *  for controls made of several boxes. */
  float?: "auto" | "fixed" | "outside"
  children: (aria: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode
}) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined
  const control = children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })
  const hintEl = hint ? (
    <p id={hintId} className="text-base text-muted-foreground">
      {hint}
    </p>
  ) : (
    aligned && <span aria-hidden className="hidden sm:block" />
  )
  const errorEl = error ? (
    <p id={errorId} className="text-base font-bold text-destructive">
      {error}
    </p>
  ) : (
    aligned && <span aria-hidden className="hidden sm:block" />
  )
  if (float === "outside") {
    return (
      <div className={aligned ? "flex flex-col gap-1.5 sm:row-span-4 sm:grid sm:grid-rows-subgrid sm:[&>*]:min-w-0" : "flex flex-col gap-1.5"}>
        <Label htmlFor={id}>{label}</Label>
        {control}
        {hintEl}
        {errorEl}
      </div>
    )
  }
  return (
    <div className={aligned ? "flex flex-col gap-1.5 sm:row-span-3 sm:grid sm:grid-rows-subgrid sm:[&>*]:min-w-0" : "flex flex-col gap-1.5"}>
      <div className="float-field" data-float={float}>
        {control}
        <label htmlFor={id} className="float-label">
          {label}
        </label>
      </div>
      {hintEl}
      {errorEl}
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
