"use server"

import { getMyCaregiver } from "@/lib/caregiver/data"
import { createAdminClient } from "@/lib/supabase/admin"
import { serverEnv } from "@/lib/env"
import { createSession, diditConfigured, MAX_ID_CHECK_ATTEMPTS } from "@/lib/didit/client"

/** An unfinished session is reused for this long instead of paying for a new one. */
const REUSE_HOURS = 24
const OPEN = ["Not Started", "In Progress", "Resubmitted"]

export type StartIdCheckResult = { ok: true; url: string } | { ok: false; message: string }

/** Sends the applicant to Didit to enter their NIN. The result arrives later by webhook. */
export async function startIdCheck(): Promise<StartIdCheckResult> {
  const { caregiver, supabase } = await getMyCaregiver()
  if (!caregiver.application_submitted_at || !["applied", "checks"].includes(caregiver.status)) {
    return { ok: false, message: "The NIN check opens once your application has been sent." }
  }
  if (!diditConfigured()) {
    return { ok: false, message: "The online NIN check is not available yet. A coordinator will check your ID with you." }
  }

  const { data: past } = await supabase
    .from("id_verifications")
    .select("status, url, created_at")
    .eq("caregiver_id", caregiver.id)
    .order("created_at", { ascending: false })
  const sessions = past ?? []
  if (sessions.some((s) => s.status === "Approved")) return { ok: false, message: "Your NIN has already been checked." }
  if (sessions.some((s) => s.status === "In Review")) {
    return { ok: false, message: "Your NIN check is being reviewed. A coordinator will contact you." }
  }
  const latest = sessions[0]
  if (latest && OPEN.includes(latest.status) && Date.now() - new Date(latest.created_at).getTime() < REUSE_HOURS * 3600_000) {
    return { ok: true, url: latest.url }
  }
  if (sessions.length >= MAX_ID_CHECK_ATTEMPTS) {
    return { ok: false, message: "The online check did not work for you. A coordinator will contact you to check your ID another way." }
  }

  try {
    const session = await createSession({
      vendorData: caregiver.id,
      callback: `${serverEnv().NEXT_PUBLIC_SITE_URL}/caregiver?id_check=done`,
    })
    const { error } = await createAdminClient()
      .from("id_verifications")
      .insert({ caregiver_id: caregiver.id, session_id: session.sessionId, url: session.url })
    if (error) throw new Error(error.message)
    return { ok: true, url: session.url }
  } catch (e) {
    console.error("Could not start Didit session", e instanceof Error ? e.message : e)
    return { ok: false, message: "We could not start the check. Try again in a few minutes." }
  }
}
