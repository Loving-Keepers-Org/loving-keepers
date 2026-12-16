import type { Metadata } from "next"
import Link from "next/link"
import { AdminNav } from "@/components/admin/admin-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "People and data requests | Loving Keepers admin" }

const ROLE = { family: "Family", caregiver: "Caregiver", coordinator: "Coordinator", admin: "Admin" } as const
const STATUS = { active: "", suspended: ", paused", deleted: ", details removed" } as const

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") {
    return (
      <>
        <AdminNav current="people" />
        <h1 className="text-3xl">People and data requests</h1>
        <p className="mt-4">Only admins handle data requests.</p>
      </>
    )
  }
  const q = ((await searchParams).q ?? "").trim().slice(0, 80)
  const supabase = await createClient()
  // PostgREST "or" filter: strip characters that have meaning in it.
  const term = q.replace(/[,()*%\\]/g, " ").trim()
  const { data: rows, error } =
    term.length >= 3
      ? await supabase
          .from("profiles")
          .select("id, full_name, email, phone, role, status")
          .or(`full_name.ilike.*${term}*,email.ilike.*${term}*,phone.ilike.*${term}*`)
          .order("full_name")
          .limit(50)
      : { data: null, error: null }

  return (
    <>
      <AdminNav current="people" />
      <h1 className="text-3xl">People and data requests</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        When someone asks for a copy of their data or for it to be removed, find them here. Check who they are first, for example by replying
        to the email address on their account.
      </p>
      <form method="get" className="mt-6 flex flex-col gap-3 rounded-xl bg-card p-5 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="q">Name, email or phone</Label>
          <Input id="q" name="q" defaultValue={q} minLength={3} />
        </div>
        <Button type="submit" variant="outline">
          Find
        </Button>
      </form>
      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The search did not work. Try again.
        </p>
      ) : rows === null ? (
        q && <p className="mt-6 text-muted-foreground">Type at least 3 characters.</p>
      ) : !rows.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">Nobody matches.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/people/${p.id}`} className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground">
                <span className="text-lg font-bold">{p.full_name || "No name"}</span>
                <span className="text-base break-all text-muted-foreground">
                  {ROLE[p.role]}
                  {STATUS[p.status]} · {[p.email, p.phone].filter(Boolean).join(" · ") || "no contact details"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
