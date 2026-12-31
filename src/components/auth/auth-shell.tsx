import { SiteHeader } from "@/components/site/site-header"

/**
 * Sign-in, sign-up and account screens: the form, centred, under the site's header.
 */
export function AuthShell({
  title,
  intro,
  children,
  footer,
  above,
}: {
  title: string
  intro?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  /** Shown above the heading, e.g. the family / caregiver switch. */
  above?: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader />

      <main id="main" className="flex flex-1 justify-center px-5 pt-6 pb-16 sm:items-center sm:px-8 sm:pt-8">
        <div className="w-full max-w-md sm:max-w-lg sm:rounded-3xl sm:bg-surface sm:p-10 sm:shadow-[0_1px_2px_rgb(31_38_41/0.05),0_10px_30px_rgb(31_38_41/0.07)]">
          {above && <div className="mb-8">{above}</div>}
          <h1 className="text-3xl leading-tight sm:text-4xl">{title}</h1>
          {intro && <div className="mt-3 text-lg text-muted-foreground">{intro}</div>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 flex flex-col gap-1 border-t border-line pt-6 text-base">{footer}</div>}
        </div>
      </main>
    </div>
  )
}
