import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { homeFor, isStaff, type Role } from "./roles"

export type SessionProfile = {
  id: string
  role: Role
  full_name: string
  phone: string | null
  phone_verified: boolean
  email: string | null
  status: "active" | "suspended" | "deleted"
}

export type Session = {
  userId: string
  profile: SessionProfile
  /** aal2 once two-step sign-in is done. Staff rights in the database need it. */
  aal: "aal1" | "aal2"
}

/** The signed-in person and their profile, read once per request (through RLS). */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone, phone_verified, email, status")
    .eq("user_id", user.id)
    .single()
  if (!profile) return null

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return {
    userId: user.id,
    profile: profile as SessionProfile,
    aal: aal?.currentLevel === "aal2" ? "aal2" : "aal1",
  }
})

/** Where a signed-in person should go next, given what they still have to do. */
export function nextStepFor(session: Session): string {
  const { role, phone_verified } = session.profile
  if (isStaff(role)) return session.aal === "aal2" ? "/admin" : "/staff/two-step"
  if (!phone_verified) return "/verify-phone"
  return homeFor(role)
}

export type AreaAccess =
  | { allowed: true; session: Session }
  | { allowed: false; reason: "wrong-role" | "inactive"; session: Session }

/**
 * Gate for each portal's layout. Sends people who are signed out to log in, staff without
 * two-step sign-in to the code screen, and families and caregivers without a verified phone to
 * phone verification. Anyone else in the wrong area is refused.
 */
export async function requireArea(area: "family" | "caregiver" | "admin"): Promise<AreaAccess> {
  const session = await getSession()
  if (!session) redirect(`/log-in?next=/${area}`)

  const { role, status, phone_verified } = session.profile
  if (status !== "active") return { allowed: false, reason: "inactive", session }

  const roleMatches = area === "admin" ? isStaff(role) : role === area
  if (!roleMatches) return { allowed: false, reason: "wrong-role", session }

  if (area === "admin" && session.aal !== "aal2") redirect("/staff/two-step")
  if (area !== "admin" && !phone_verified) redirect("/verify-phone")

  return { allowed: true, session }
}
