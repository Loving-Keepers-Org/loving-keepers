import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { LogInForm } from "@/components/auth/log-in-form"
import { GoogleButton } from "@/components/auth/google-button"
import { FormMessage } from "@/components/ui/field"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/roles"
import { BECOME_CAREGIVER_HREF } from "@/components/site/links"

export const metadata: Metadata = { title: "Log in | Loving Keepers", robots: { index: false, follow: true } }

const REASONS: Record<string, { tone: "info" | "error"; text: string }> = {
  inactive: { tone: "info", text: "You were logged out after 30 days away. Log in again to carry on." },
  "signed-out": { tone: "info", text: "You have logged out." },
  link: { tone: "error", text: "That link has expired or was already used. Log in, or ask for a new link." },
  google: { tone: "error", text: "Google sign-in did not finish. Try again, or log in with your email." },
}

export default async function LogInPage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string; reason?: string }> }) {
  const session = await getSession()
  if (session) redirect(nextStepFor(session))

  const { as, next, reason } = await searchParams
  // Same login for everyone; ?as=caregiver only changes the wording.
  const caregiver = as === "caregiver"
  const notice = reason ? REASONS[reason] : undefined
  return (
    <AuthShell
      title={caregiver ? "Caregiver log in" : "Welcome back"}
      intro={caregiver ? "Log in to see your offers, visits, pay and application." : "Log in to see your requests, bookings and messages."}
      footer={
        <p>
          {caregiver ? "Not a Loving Keepers caregiver yet?" : "New to Loving Keepers?"}{" "}
          <Link
            href={caregiver ? BECOME_CAREGIVER_HREF : next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"}
            className="inline-flex min-h-11 items-center font-bold underline underline-offset-4"
          >
            {caregiver ? "Join the caregiver waitlist" : "Create an account"}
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
