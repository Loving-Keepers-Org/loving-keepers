import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { SignUpForm } from "@/components/auth/sign-up-form"
import { GoogleButton } from "@/components/auth/google-button"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Create an account | Loving Keepers" }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string }> }) {
  const params = await searchParams
  const next = safeNextPath(params.next) ?? undefined
  const session = await getSession()
  if (session) redirect(next ?? nextStepFor(session))

  const role = params.as === "caregiver" ? "caregiver" : "family"
  const isCaregiver = role === "caregiver"
  const booking = !isCaregiver && next?.startsWith("/book")
  return (
    <AuthShell
      title={isCaregiver ? "Apply to care with Loving Keepers" : booking ? "Create your account to send your request" : "Create your family account"}
      intro={
        isCaregiver
          ? "Registration is free. After this you will fill in your application and upload your documents."
          : booking
            ? "Your request is saved on this device. Once you confirm your email, you come straight back to send it."
            : "You can book care for a parent, child or relative, in Lagos or from abroad."
      }
      footer={
        <>
          <Link href={next ? `/log-in?next=${encodeURIComponent(next)}` : "/log-in"} className="inline-flex min-h-11 items-center underline underline-offset-4">
            I already have an account
          </Link>
          <Link
            href={isCaregiver ? "/sign-up" : "/sign-up?as=caregiver"}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {isCaregiver ? "I want to book care instead" : "I want to work as a caregiver"}
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <GoogleButton next={booking && next ? next : `/welcome?as=${role}`} />
        <SignUpForm key={role} role={role} next={next} />
      </div>
    </AuthShell>
  )
}
