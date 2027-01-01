import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

// placeholder=" " by default, so a label inside the field can tell when the box is empty.
function Input({ className, type, placeholder = " ", ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      placeholder={placeholder}
      data-slot="input"
      className={cn(
        "min-h-12 w-full min-w-0 rounded-xl border border-input bg-surface px-4 py-2 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-mist disabled:opacity-70 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
