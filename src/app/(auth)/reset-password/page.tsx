import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { getSession } from "@/lib/auth/session"
import { isStaff } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Choose a new password | Loving Keepers", robots: { index: false, follow: true } }

// Reached from the email link, which opens a session first (see /auth/callback). Admins have two-step
// sign-in, and Supabase only changes their password once the code is entered, so they do that first.
export default async function ResetPasswordPage() {
  const session = await getSession()
  if (!session) redirect("/log-in")
  if (isStaff(session.profile.role) && session.aal !== "aal2") redirect("/staff/two-step?then=reset")
  return (
    <AuthShell title="Choose a new password">
      <ResetPasswordForm />
    </AuthShell>
  )
}
