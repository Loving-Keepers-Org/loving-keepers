"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/auth/session"
import { isStaff } from "@/lib/auth/roles"
import { overLimit, waitMessage } from "@/lib/security/rate-limit"
import { codeSchema, fieldErrorsFrom, type ActionResult } from "@/lib/validation/auth"

export type Enrolment = ActionResult & { factorId?: string; qrCode?: string; secret?: string }

async function staffOnly() {
  const session = await getSession()
  if (!session || !isStaff(session.profile.role)) redirect("/dashboard")
  return session
}

/** Starts authenticator-app set-up and returns the QR code to scan. */
export async function startEnrolment(): Promise<Enrolment> {
  await staffOnly()
  const supabase = await createClient()

  // An earlier, unfinished set-up would block a new one.
  const { data: factors } = await supabase.auth.mfa.listFactors()
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id })
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator app",
    issuer: "Loving Keepers",
  })
  if (error || !data) return { ok: false, message: "We could not start set-up. Refresh the page and try again." }
  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
}

/** Checks a 6-digit code from the authenticator app; success raises the session to aal2. */
export async function verifyTwoStep(input: { factorId: string; code: string; reset?: boolean }): Promise<ActionResult> {
  const session = await staffOnly()
  const parsed = codeSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  // Codes are 6 digits, so guesses must be few: 5 tries every 5 minutes per account.
  const wait = await overLimit([{ name: "twoStepUser", key: session.profile.id }])
  if (wait) return { ok: false, fieldErrors: { code: waitMessage(wait) } }

  const supabase = await createClient()
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: input.factorId, code: parsed.data.code })
  if (error) {
    return {
      ok: false,
      fieldErrors: { code: "That code did not work. Codes change every 30 seconds: use the one showing now." },
    }
  }
  redirect(input.reset === true ? "/reset-password" : "/admin")
}
