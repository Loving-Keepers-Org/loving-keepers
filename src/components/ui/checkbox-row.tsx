import * as React from "react"
import { cn } from "cn"

// A whole-row tap target (44px) around a native checkbox.
export function CheckboxRow({
  label,
  description,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { label: React.ReactNode; description?: React.ReactNode }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-mist has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70",
        className,
      )}
    >
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" {...props} />
      <span className="flex flex-col">
        <span>{label}</span>
        {description && <span className="text-base text-muted-foreground">{description}</span>}
      </span>
    </label>
  )
}
