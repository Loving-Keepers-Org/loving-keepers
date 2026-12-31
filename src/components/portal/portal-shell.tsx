import { Wordmark } from "@/components/brand/wordmark"
import { SignOutButton } from "./sign-out-button"

export function PortalShell({ home, name, nav, children }: { home: string; name: string; nav?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-surface px-5 py-2">
        <Wordmark href={home} />
        <div className="flex items-center gap-3">
          <span className="hidden text-base text-muted-foreground sm:inline">{name}</span>
          <SignOutButton />
        </div>
      </header>
      {nav ? (
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-5 pt-6 pb-16 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-8">
          {nav}
          <main className="min-w-0">
            <div className="max-w-5xl">{children}</div>
          </main>
        </div>
      ) : (
        <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-8 pb-16">{children}</main>
      )}
    </div>
  )
}
