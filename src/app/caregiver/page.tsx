import type { Metadata } from "next"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Your caregiver dashboard | Loving Keepers" }

const STATUS_TEXT: Record<string, string> = {
  applied: "Your application is open. Finish it so a coordinator can review it.",
  checks: "A coordinator is checking your ID, address and references.",
  interview: "A coordinator will contact you to arrange your interview and practical assessment.",
  approved: "You are approved. Offers for your approved services will appear here.",
  suspended: "Your account is on hold while a coordinator reviews it.",
  rejected: "Your application was not successful this time.",
}

export default async function CaregiverHome() {
  const access = await requireArea("caregiver")
  if (!access.allowed) return null
  const supabase = await createClient()
  const { data: caregiver } = await supabase
    .from("caregivers")
    .select("status")
    .eq("profile_id", access.session.profile.id)
    .single()
  const firstName = access.session.profile.full_name.split(" ")[0]
  return (
    <>
      <h1 className="text-3xl">Welcome, {firstName}</h1>
      <section className="mt-8 rounded-xl bg-card p-6">
        <h2 className="text-xl">Your application</h2>
        <p className="mt-2 text-muted-foreground">{STATUS_TEXT[caregiver?.status ?? "applied"]}</p>
      </section>
    </>
  )
}
