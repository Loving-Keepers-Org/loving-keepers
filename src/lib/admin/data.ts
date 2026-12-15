import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { Stage } from "./pipeline"

export type PipelineFilter = Stage | "draft"

/** Applicants per stage. "draft" = started an application but not sent it. */
export async function stageCounts(): Promise<Record<PipelineFilter, number>> {
  const supabase = await createClient()
  const { data } = await supabase.from("caregivers").select("status, application_submitted_at")
  const counts: Record<PipelineFilter, number> = {
    draft: 0, applied: 0, checks: 0, interview: 0, approved: 0, suspended: 0, rejected: 0,
  }
  for (const row of data ?? []) {
    if (row.status === "applied" && !row.application_submitted_at) counts.draft++
    else counts[row.status]++
  }
  return counts
}

export async function serviceNames(): Promise<Record<string, string>> {
  const supabase = await createClient()
  const { data } = await supabase.from("services").select("code, name").order("sort_order")
  return Object.fromEntries((data ?? []).map((s) => [s.code, s.name]))
}
