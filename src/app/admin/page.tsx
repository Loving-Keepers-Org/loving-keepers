import type { Metadata } from "next"
import { requireArea } from "@/lib/auth/session"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

export default async function AdminHome() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  return (
    <>
      <h1 className="text-3xl">Admin console</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {access.session.profile.role === "admin" ? "an admin" : "a coordinator"}, with two-step sign-in.
      </p>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Nothing to review yet</h2>
        <p className="mt-2 text-muted-foreground">
          New caregiver applications and booking requests will be listed here.
        </p>
      </section>
    </>
  )
}
