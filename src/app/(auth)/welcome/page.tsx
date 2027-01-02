import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { AccountSetupForm } from "@/components/auth/account-setup-form"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Finish setting up | Loving Keepers", robots: { index: false, follow: true } }

// Accounts made with Google arrive here once, to say whether they book care or apply to work.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string }> }) {
  const session = await getSession()
  if (!session) redirect("/log-in?next=/welcome")
  const step = nextStepFor(session)
  if (step !== "/welcome") redirect(step)

  const params = await searchParams
  const as = params.as
  const next = safeNextPath(params.next) ?? undefined
  const role = as === "caregiver" || as === "family" ? as : undefined
  const name = session.profile.full_name.split(" ")[0]
  return (
    <AuthShell
      title={name ? `Welcome, ${name}` : "Welcome"}
      intro="Tell us a little more to finish setting up your account."
      footer={
        <p className="text-base text-muted-foreground">
          By continuing you agree to our <Link className="underline" href="/terms">terms</Link> and{" "}
          <Link className="underline" href="/privacy">privacy notice</Link>.
        </p>
      }
    >
      <AccountSetupForm role={role} next={next} />
    </AuthShell>
  )
}
