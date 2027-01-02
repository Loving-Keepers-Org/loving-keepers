import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth/auth-shell"
import { SignUpForm } from "@/components/auth/sign-up-form"
import { GoogleButton } from "@/components/auth/google-button"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/roles"

export const metadata: Metadata = { title: "Create an account | Loving Keepers", robots: { index: false, follow: true } }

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
      title={isCaregiver ? "Apply to care with Loving Keepers" : booking ? "Create your account to send your request" : "Create your account"}
      intro={
        isCaregiver
          ? "Registration is free. After this you will fill in your application and upload your documents."
          : booking
            ? "Your request is saved on this device. Once you confirm your email, you come straight back to send it."
            : "You can book care for a parent, child or relative, in Nigeria or from abroad."
      }
      above={
        booking ? undefined : (
          <nav aria-label="Account type" className="grid grid-cols-2 gap-1 rounded-full bg-mist p-1">
            {(
              [
                ["family", "I need care", "/sign-up"],
                ["caregiver", "I want to give care", "/sign-up?as=caregiver"],
              ] as const
            ).map(([key, label, href]) => (
              <Link
                key={key}
                href={next && key === "family" ? `${href}?next=${encodeURIComponent(next)}` : href}
                aria-current={role === key ? "page" : undefined}
                className={
                  role === key
                    ? "inline-flex min-h-11 items-center justify-center rounded-full bg-surface px-3 text-base font-bold shadow-sm"
                    : "inline-flex min-h-11 items-center justify-center rounded-full px-3 text-base font-bold text-muted-foreground hover:text-foreground"
                }
              >
                {label}
              </Link>
            ))}
          </nav>
        )
      }
      footer={
        <p>
          Already have an account?{" "}
          <Link href={next ? `/log-in?next=${encodeURIComponent(next)}` : isCaregiver ? "/log-in?as=caregiver" : "/log-in"} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            Log in
          </Link>
        </p>
      }
    >
      <div className="flex flex-col gap-5">
        <GoogleButton next={booking && next ? next : `/welcome?as=${role}`} />
        <SignUpForm key={role} role={role} next={next} />
      </div>
    </AuthShell>
  )
}
