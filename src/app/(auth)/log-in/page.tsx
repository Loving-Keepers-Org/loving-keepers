import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { LogInForm } from "@/components/auth/log-in-form"
import { GoogleButton } from "@/components/auth/google-button"
import { FormMessage } from "@/components/ui/field"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Log in | Loving Keepers" }

const REASONS: Record<string, { tone: "info" | "error"; text: string }> = {
  inactive: { tone: "info", text: "You were logged out after 30 days away. Log in again to carry on." },
  "signed-out": { tone: "info", text: "You have logged out." },
  link: { tone: "error", text: "That link has expired or was already used. Log in, or ask for a new link." },
  google: { tone: "error", text: "Google sign-in did not finish. Try again, or log in with your email." },
}

export default async function LogInPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const session = await getSession()
  if (session) redirect(nextStepFor(session))

  const { next, reason } = await searchParams
  const notice = reason ? REASONS[reason] : undefined
  return (
    <AuthShell
      title="Welcome back"
      intro="Log in to see your requests, bookings and messages."
      footer={
        <p>
          New to Loving Keepers?{" "}
          <Link href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            Create an account
          </Link>
        </p>
      }
    >
      <div className="flex flex-col gap-5">
        {notice && <FormMessage tone={notice.tone}>{notice.text}</FormMessage>}
        <GoogleButton next={safeNextPath(next) ?? "/dashboard"} />
        <LogInForm next={safeNextPath(next) ?? undefined} />
      </div>
    </AuthShell>
  )
}
