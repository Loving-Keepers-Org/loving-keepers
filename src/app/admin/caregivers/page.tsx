import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { serviceNames, stageCounts, type PipelineFilter } from "@/lib/admin/data"
import { STAGES } from "@/lib/admin/pipeline"
import { lagosDate } from "@/lib/dates"
import { AdminNav } from "@/components/admin/admin-nav"

export const metadata: Metadata = { title: "Caregivers | Loving Keepers admin" }

const FILTERS: { key: PipelineFilter; label: string }[] = [
  ...STAGES.map(({ key, label }) => ({ key, label })),
  { key: "draft", label: "Started, not sent" },
]

export default async function CaregiversPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { stage: raw } = await searchParams
  const stage: PipelineFilter = FILTERS.some((f) => f.key === raw) ? (raw as PipelineFilter) : "applied"

  const supabase = await createClient()
  let query = supabase
    .from("caregivers")
    .select(
      "id, status, application_submitted_at, application_step, created_at, profiles(full_name), service_areas(name), caregiver_services(service_code, status)",
    )
    .limit(100)
  query =
    stage === "draft"
      ? query.eq("status", "applied").is("application_submitted_at", null).order("created_at", { ascending: false })
      : query
          .eq("status", stage)
          .not("application_submitted_at", "is", null)
          .order("application_submitted_at", { ascending: true }) // oldest first: first come, first reviewed

  const [{ data: rows, error }, counts, names] = await Promise.all([query, stageCounts(), serviceNames()])

  // Checklist progress for the stages that have one.
  const progress = new Map<string, { done: number; total: number }>()
  if (stage === "checks" || stage === "interview") {
    const lists = await Promise.all(
      (rows ?? []).map((r) => supabase.rpc("caregiver_checklist", { p_caregiver_id: r.id }).then((res) => [r.id, res.data] as const)),
    )
    for (const [id, items] of lists) {
      const relevant = (items ?? []).filter((i) => i.stage === stage)
      progress.set(id, { done: relevant.filter((i) => i.done).length, total: relevant.length })
    }
  }

  const current = FILTERS.find((f) => f.key === stage)!

  return (
    <>
      <AdminNav current="caregivers" />
      <h1 className="text-3xl">Caregivers</h1>
      <nav aria-label="Pipeline stages" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <li key={f.key}>
              <Link
                href={`/admin/caregivers?stage=${f.key}`}
                aria-current={f.key === stage ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  f.key === stage
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-surface hover:bg-mist",
                )}
              >
                {f.label}
                <span className="font-normal">({counts[f.key]})</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <h2 className="mt-8 text-xl">{current.label}</h2>
      {stage === "draft" && (
        <p className="mt-1 text-muted-foreground">
          These people have started but not sent an application. You can look, but not move them.
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-4 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-4 rounded-xl bg-card p-6 text-muted-foreground">Nobody here right now.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {rows.map((r) => {
            const p = progress.get(r.id)
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/caregivers/${r.id}`}
                  className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <span className="text-lg font-bold">{r.profiles?.full_name || "No name yet"}</span>
                  <span className="text-muted-foreground">
                    {r.service_areas?.name ?? "No area chosen"}
                    {" · "}
                    {r.caregiver_services.length
                      ? r.caregiver_services.map((s) => names[s.service_code] ?? s.service_code).join(", ")
                      : "No services chosen"}
                  </span>
                  <span className="text-muted-foreground">
                    {r.application_submitted_at
                      ? `Sent ${lagosDate(r.application_submitted_at)}`
                      : `Started ${lagosDate(r.created_at)}`}
                    {p && ` · Checklist ${p.done} of ${p.total} done`}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
