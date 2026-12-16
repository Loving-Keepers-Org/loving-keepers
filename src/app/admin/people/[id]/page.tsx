import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminNav } from "@/components/admin/admin-nav"
import { ExportButton, RemoveForm } from "@/components/admin/people-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Person | Loving Keepers admin" }

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()
  const [{ data: p }, { data: history }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, role, status, created_at, caregivers(id)").eq("id", id).maybeSingle(),
    supabase.from("audit_log").select("id, action, created_at, after").eq("entity", "profiles").eq("entity_id", id).in("action", ["export", "anonymise"]).order("created_at", { ascending: false }),
  ])
  if (!p) notFound()
  const removed = p.status === "deleted"

  return (
    <>
      <AdminNav current="people" />
      <Link href="/admin/people" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to people
      </Link>
      <h1 className="mt-2 text-3xl">{p.full_name || "No name"}</h1>
      <p className="mt-2 break-all">
        {[p.email, p.phone].filter(Boolean).join(" · ") || "No contact details"} · account opened {lagosDateTime(p.created_at)}
      </p>
      {p.caregivers && (
        <p className="mt-2">
          <Link href={`/admin/caregivers/${p.caregivers.id}`} className="underline underline-offset-4">
            Open their caregiver record
          </Link>
        </p>
      )}
      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Copy of their data">
          <p className="mb-4">A file with everything we hold about them: account, care details, bookings, payments, messages and, for caregivers, their application.</p>
          <ExportButton profileId={p.id} fileName={`loving-keepers-data-${p.id.slice(0, 8)}.json`} />
        </Panel>
        <Panel title="Remove their details">
          {removed ? <p>Their details have already been removed.</p> : <RemoveForm profileId={p.id} />}
        </Panel>
        {!!history?.length && (
          <Panel title="Requests handled">
            <ul className="flex flex-col gap-2">
              {history.map((h) => (
                <li key={h.id}>
                  {h.action === "export" ? "Data exported" : "Details removed"}, {lagosDateTime(h.created_at)}
                  {h.action === "anonymise" && (h.after as { reason?: string } | null)?.reason ? `: ${(h.after as { reason: string }).reason}` : ""}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}
