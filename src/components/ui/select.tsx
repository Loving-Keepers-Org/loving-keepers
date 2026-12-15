import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

// Native select: works with screen readers and phone pickers without extra JavaScript.
function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(
          "min-h-11 w-full appearance-none rounded-md border border-input bg-surface py-2 pr-10 pl-3 text-base text-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-mist aria-invalid:border-destructive",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2" />
    </div>
  )
}

export { Select }
