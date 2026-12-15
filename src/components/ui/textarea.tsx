import * as React from "react"
import { cn } from "cn"

function Textarea({ className, rows = 4, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "w-full rounded-md border border-input bg-surface px-3 py-2 text-base text-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
