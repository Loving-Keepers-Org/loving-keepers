import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"
import { cn } from "cn"

// Every control: hover, pressed, focus-visible, disabled and loading states; 44px tap target.
const variants = cva(
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-transparent px-5 text-base font-bold whitespace-nowrap transition-[background-color,transform] duration-150 outline-none select-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        // Teal is for the one main action on a screen.
        default: "bg-primary text-primary-foreground hover:bg-accent-hover",
        outline: "border-input bg-surface text-foreground hover:bg-mist",
        ghost: "text-foreground hover:bg-mist",
        link: "min-h-11 px-0 text-foreground underline underline-offset-4 hover:text-accent-hover",
      },
      size: {
        default: "",
        full: "min-h-12 w-full text-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof variants> & {
    /** Shows a spinner, sets aria-busy and blocks a second press. */
    loading?: boolean
  }

function Button({ className, variant, size, loading = false, disabled, children, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Loader2 aria-hidden className="animate-spin" />}
      {children}
    </ButtonPrimitive>
  )
}

/** The button classes, merged so a variant's border or colour wins over the base (also for links styled as buttons). */
function buttonVariants(props?: Parameters<typeof variants>[0]) {
  return cn(variants(props))
}

export { Button, buttonVariants }
