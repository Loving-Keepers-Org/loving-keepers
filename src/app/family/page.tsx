import type { Metadata } from "next"
import { requireArea } from "@/lib/auth/session"

export const metadata: Metadata = { title: "Your family dashboard | Loving Keepers" }

export default async function FamilyHome() {
  const access = await requireArea("family")
  if (!access.allowed) return null
  const firstName = access.session.profile.full_name.split(" ")[0]
  return (
    <>
      <h1 className="text-3xl">Welcome, {firstName}</h1>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">No bookings yet</h2>
        <p className="mt-2 text-muted-foreground">
          Add the person who needs care, then request a caregiver. A coordinator will send you 1 to 3 caregivers to
          choose from.
        </p>
      </section>
    </>
  )
}
