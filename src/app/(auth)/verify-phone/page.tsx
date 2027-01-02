import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { VerifyPhoneForm } from "@/components/auth/verify-phone-form"
import { getSession } from "@/lib/auth/session"
import { homeFor, isStaff } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Verify your phone | Loving Keepers", robots: { index: false, follow: true } }

export default async function VerifyPhonePage() {
  const session = await getSession()
  if (!session) redirect("/log-in?next=/verify-phone")
  const { role, phone, phone_verified } = session.profile
  if (isStaff(role)) redirect("/staff/two-step")
  if (phone_verified || !session.phoneCheckRequired) redirect(homeFor(role))

  return (
    <AuthShell
      title="Verify your phone"
      intro="We text a 6-digit code to the number below. Our team uses this number to reach you about bookings."
    >
      <VerifyPhoneForm initialPhone={phone ?? ""} />
    </AuthShell>
  )
}
