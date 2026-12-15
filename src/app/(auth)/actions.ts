"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import type { AuthError } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { LAST_SEEN_COOKIE, siteUrl } from "@/lib/auth/config"
import { safeNextPath } from "@/lib/auth/roles"
import { maskPhone, normalisePhone } from "@/lib/phone"
import {
  codeSchema,
  fieldErrorsFrom,
  forgotPasswordSchema,
  logInSchema,
  phoneSchema,
  resetPasswordSchema,
  signUpSchema,
  type ActionResult,
  type CodeInput,
  type ForgotPasswordInput,
  type LogInInput,
  type PhoneInput,
  type ResetPasswordInput,
  type SignUpInput,
} from "@/lib/validation/auth"

// Plain-language messages for the Supabase errors people actually hit.
function friendly(error: AuthError): string {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Log in, or reset your password if you have forgotten it."
    case "invalid_credentials":
      return "That email and password do not match. Check them and try again."
    case "email_not_confirmed":
      return "Confirm your email first: open the link we sent you, then log in."
    case "phone_exists":
      return "That phone number is already used by another account."
    case "otp_expired":
    case "invalid_otp":
      return "That code is wrong or has expired. Check it, or send a new code."
    case "weak_password":
      return "Choose a stronger password: longer, and not one you use elsewhere."
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
    case "over_sms_send_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again."
    case "sms_send_failed":
      return "We could not send the text message. Check the number, or try again in a minute."
    default:
      return "Something went wrong on our side. Try again, and contact us if it keeps happening."
  }
}

export async function signUp(input: SignUpInput): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { role, fullName, email, password, country } = parsed.data
  const phone = normalisePhone(parsed.data.phone)!

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/callback?next=/verify-phone`,
      // Read by the database when it creates the profile. Staff roles cannot be requested.
      data: { role, full_name: fullName, phone, country },
    },
  })
  if (error) return { ok: false, message: friendly(error) }
  if (data.session) redirect("/verify-phone")
  return {
    ok: true,
    message: `We have sent a link to ${email}. Open it on this device to confirm your email, then you will verify your phone.`,
  }
}

export async function logIn(input: LogInInput): Promise<ActionResult> {
  const parsed = logInSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })
  if (error) return { ok: false, message: friendly(error) }

  const session = await getSession()
  if (!session || session.profile.status !== "active") {
    await supabase.auth.signOut({ scope: "local" })
    return { ok: false, message: "This account is paused. Contact Loving Keepers to sort it out." }
  }

  const step = nextStepFor(session)
  const wanted = safeNextPath(parsed.data.next)
  // Follow ?next= only once nothing else (phone, two-step) is outstanding.
  const isFinalStep = !["/verify-phone", "/staff/two-step"].includes(step)
  redirect(isFinalStep && wanted ? wanted : step)
}

export async function sendPhoneCode(input: PhoneInput): Promise<ActionResult> {
  const parsed = phoneSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const phone = normalisePhone(parsed.data.phone)!

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ phone })
  if (error) return { ok: false, message: friendly(error) }
  return { ok: true, message: `We have sent a 6-digit code to ${maskPhone(phone)}.` }
}

export async function verifyPhoneCode(input: PhoneInput & CodeInput): Promise<ActionResult> {
  const phoneParsed = phoneSchema.safeParse(input)
  const codeParsed = codeSchema.safeParse(input)
  if (!phoneParsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(phoneParsed.error) }
  if (!codeParsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(codeParsed.error) }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({
    phone: normalisePhone(phoneParsed.data.phone)!,
    token: codeParsed.data.code,
    type: "phone_change",
  })
  if (error) return { ok: false, fieldErrors: { code: friendly(error) } }
  redirect("/dashboard")
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  })
  // Same answer whether or not the account exists, so the form cannot be used to find accounts.
  if (error && error.code?.startsWith("over_")) return { ok: false, message: friendly(error) }
  return {
    ok: true,
    message: `If ${parsed.data.email} has a Loving Keepers account, we have emailed it a link to choose a new password. The link works for one hour.`,
  }
}

export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) return { ok: false, message: friendly(error) }
  redirect("/dashboard?notice=password-changed")
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: "local" })
  ;(await cookies()).delete(LAST_SEEN_COOKIE)
  redirect("/log-in?reason=signed-out")
}
