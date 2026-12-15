import { Wordmark } from "@/components/brand/wordmark"

export function AuthShell({
  title,
  intro,
  children,
  footer,
}: {
  title: string
  intro?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-5 py-3">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-6 pb-16">
        <h1 className="text-3xl">{title}</h1>
        {intro && <div className="mt-3 text-muted-foreground">{intro}</div>}
        <div className="mt-8 rounded-xl bg-card p-5 sm:p-6">{children}</div>
        {footer && <div className="mt-6 flex flex-col gap-1">{footer}</div>}
      </main>
    </div>
  )
}
