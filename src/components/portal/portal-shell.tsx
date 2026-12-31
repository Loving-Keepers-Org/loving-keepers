import { Wordmark } from "@/components/brand/wordmark"
import { SignOutButton } from "./sign-out-button"

export function PortalShell({ home, name, children }: { home: string; name: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-surface px-5 py-2">
        <Wordmark href={home} />
        <div className="flex items-center gap-3">
          <span className="hidden text-base text-muted-foreground sm:inline">{name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-8 pb-16">{children}</main>
    </div>
  )
}
