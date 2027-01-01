import * as React from "react"
import { cn } from "cn"

// placeholder=" " by default, so a label inside the field can tell when the box is empty.
function Textarea({ className, rows = 4, placeholder = " ", ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      placeholder={placeholder}
      className={cn(
        "w-full rounded-xl border border-input bg-surface px-4 py-3 text-base text-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
