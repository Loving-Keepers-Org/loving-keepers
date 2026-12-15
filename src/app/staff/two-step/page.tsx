import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { TwoStepChallenge, TwoStepEnrol } from "@/components/auth/two-step-form"
import { SignOutButton } from "@/components/portal/sign-out-button"
import { getSession } from "@/lib/auth/session"
import { homeFor, isStaff } from "@/lib/auth/roles"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Two-step sign-in | Loving Keepers" }

export default async function TwoStepPage() {
  const session = await getSession()
  if (!session) redirect("/log-in?next=/admin")
  if (!isStaff(session.profile.role)) redirect(homeFor(session.profile.role))
  if (session.aal === "aal2") redirect("/admin")

  const supabase = await createClient()
  const { data } = await supabase.auth.mfa.listFactors()
  const factor = data?.totp.find((f) => f.status === "verified")

  return (
    <AuthShell
      title={factor ? "Enter your sign-in code" : "Set up two-step sign-in"}
      intro={
        factor
          ? "Staff accounts need a code from your authenticator app each time you sign in."
          : "Staff accounts can see families' details and move money, so they need a second step at sign-in."
      }
      footer={<SignOutButton variant="link" />}
    >
      {factor ? <TwoStepChallenge factorId={factor.id} /> : <TwoStepEnrol />}
    </AuthShell>
  )
}
