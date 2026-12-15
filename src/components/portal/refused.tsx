import Link from "next/link"
import { Wordmark } from "@/components/brand/wordmark"
import { homeFor, type Role } from "@/lib/auth/roles"
import { SignOutButton } from "./sign-out-button"

// Shown when someone signed in opens another role's area. Nothing from that area is loaded.
export function Refused({ role, reason }: { role: Role; reason: "wrong-role" | "inactive" }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-5 py-3">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-6 pb-16">
        {reason === "inactive" ? (
          <>
            <h1 className="text-3xl">Your account is paused</h1>
            <p className="mt-3">Contact Loving Keepers and a coordinator will help you.</p>
            <div className="mt-8">
              <SignOutButton />
            </div>
          </>
        ) : (
          <>
            <h1 className="text-3xl">This page is not part of your account</h1>
            <p className="mt-3">You are logged in with a different kind of account, so you cannot open this page.</p>
            <Link
              href={homeFor(role)}
              className="mt-8 inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-accent-hover"
            >
              Go to my dashboard
            </Link>
          </>
        )}
      </main>
    </div>
  )
}
