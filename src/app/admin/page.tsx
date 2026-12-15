import type { Metadata } from "next"
import Link from "next/link"
import { requireArea } from "@/lib/auth/session"
import { stageCounts } from "@/lib/admin/data"
import { STAGES } from "@/lib/admin/pipeline"
import { AdminNav } from "@/components/admin/admin-nav"

export const metadata: Metadata = { title: "Admin console | Loving Keepers" }

export default async function AdminHome() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const counts = await stageCounts()
  const waiting = counts.applied + counts.checks + counts.interview

  return (
    <>
      <AdminNav current="overview" />
      <h1 className="text-3xl">Admin console</h1>
      <p className="mt-2 text-muted-foreground">
        Signed in as {access.session.profile.role === "admin" ? "an admin" : "a coordinator"}, with two-step sign-in.
      </p>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Caregiver applications</h2>
        <p className="mt-2 text-muted-foreground">
          {waiting === 0 ? "Nothing waiting for review." : `${waiting} waiting for a coordinator.`}
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {STAGES.map((s) => (
            <li key={s.key}>
              <Link
                href={`/admin/caregivers?stage=${s.key}`}
                className="flex flex-col rounded-md bg-mist p-4 hover:ring-1 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-2xl font-bold">{counts[s.key]}</span>
                <span>{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4">
          <Link href="/admin/caregivers?stage=draft" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {counts.draft} started but not sent
          </Link>
        </p>
      </section>
    </>
  )
}
