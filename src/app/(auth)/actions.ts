"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import type { AuthError } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { getSession, nextStepFor } from "@/lib/auth/session"
import { LAST_SEEN_COOKIE, siteUrl } from "@/lib/auth/config"
import { safeNextPath } from "@/lib/auth/roles"
import { maskPhone, normalisePhone } from "@/lib/phone"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import {
  accountSetupSchema,
  codeSchema,
  emailChangeSchema,
  fieldErrorsFrom,
  forgotPasswordSchema,
  logInSchema,
  nameSchema,
  phoneSchema,
  resetPasswordSchema,
  signUpSchema,
  type AccountSetupInput,
  type ActionResult,
  type CodeInput,
  type EmailChangeInput,
  type ForgotPasswordInput,
  type LogInInput,
  type NameInput,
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
    case "same_password":
      return "Choose a password you have not used on this account before."
    case "insufficient_aal":
      return "Enter your two-step sign-in code first, then choose your new password."
    case "weak_password":
      return "Choose a stronger password: longer, and not one you use elsewhere."
    case "captcha_failed":
      return "We could not check that you are not a bot. Refresh the page and try again."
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
  const { role, fullName, email, password, country, trap, captchaToken } = parsed.data
  const next = safeNextPath(parsed.data.next) ?? "/dashboard"
  const phone = normalisePhone(parsed.data.phone)!
  const sent = { ok: true, message: `We have sent a link to ${email}. Open it on this device to confirm your email and finish signing up.` }
  if (trap) return sent // a bot filled the hidden field: answer as usual, create nothing

  const wait = await overLimit([{ name: "signUpIp", key: await clientIp() }])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      captchaToken,
      emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      // Read by the database when it creates the profile. Staff roles cannot be requested.
      data: { role, full_name: fullName, phone, country },
    },
  })
  if (error) return { ok: false, message: friendly(error) }
  if (data.session) redirect(next)
  return sent
}

export async function logIn(input: LogInInput): Promise<ActionResult> {
  const parsed = logInSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  if (parsed.data.trap) return { ok: false, message: "That email and password do not match. Check them and try again." }

  const wait = await overLimit([
    { name: "logInIp", key: await clientIp() },
    { name: "logInEmail", key: parsed.data.email },
  ])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { captchaToken: parsed.data.captchaToken },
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

  const session = await getSession()
  if (!session) redirect("/log-in")
  const wait = await overLimit([
    { name: "phoneCodeUser", key: session.profile.id },
    { name: "phoneCodeUserDay", key: session.profile.id },
  ])
  if (wait) return { ok: false, message: waitMessage(wait) }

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

  const session = await getSession()
  if (!session) redirect("/log-in")
  const wait = await overLimit([{ name: "phoneVerifyUser", key: session.profile.id }])
  if (wait) return { ok: false, fieldErrors: { code: waitMessage(wait) } }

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
  // Same answer whether or not the account exists, so the form cannot be used to find accounts.
  const sent = {
    ok: true,
    message: `If ${parsed.data.email} has a Loving Keepers account, we have emailed it a link to choose a new password. The link works for one hour.`,
  }
  if (parsed.data.trap) return sent

  const wait = await overLimit([
    { name: "resetIp", key: await clientIp() },
    { name: "resetEmail", key: parsed.data.email },
  ])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
    captchaToken: parsed.data.captchaToken,
  })
  if (error && (error.code?.startsWith("over_") || error.code === "captcha_failed")) return { ok: false, message: friendly(error) }
  return sent
}

export async function resetPassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }

  const session = await getSession()
  if (!session) redirect("/log-in")
  const wait = await overLimit([{ name: "newPasswordUser", key: session.profile.id }])
  if (wait) return { ok: false, message: waitMessage(wait) }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) return { ok: false, message: friendly(error) }
  redirect("/dashboard?notice=password-changed")
}

/** /welcome: an account made with Google says whether it books care or applies to work. */
export async function completeAccountSetup(input: AccountSetupInput): Promise<ActionResult> {
  const parsed = accountSetupSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }

  const session = await getSession()
  if (!session) redirect("/log-in?next=/welcome")
  const step = nextStepFor(session)
  if (step !== "/welcome") redirect(step)

  const supabase = await createClient()
  const { error } = await supabase.rpc("complete_account_setup", {
    p_role: parsed.data.role,
    p_country: parsed.data.country,
    p_phone: normalisePhone(parsed.data.phone)!,
  })
  if (error) {
    const field = error.hint && ["role", "country", "phone"].includes(error.hint) ? error.hint : null
    if (field) return { ok: false, fieldErrors: { [field]: error.message } }
    if (error.hint === "done") redirect("/dashboard")
    return { ok: false, message: "We could not save that. Try again in a moment." }
  }
  // Back to what they were doing (a booking in progress), if it suits the side they chose.
  const next = safeNextPath(parsed.data.next)
  redirect(next && (parsed.data.role === "family" || !next.startsWith("/book")) ? next : "/dashboard")
}

// Account settings: the signed-in person changes their own details. Each returns a message instead
// of leaving the page.

export async function updateName(input: NameInput): Promise<ActionResult> {
  const parsed = nameSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const session = await getSession()
  if (!session) redirect("/log-in")
  const supabase = await createClient()
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", session.profile.id)
  if (error) return { ok: false, message: "We could not save your name. Try again in a moment." }
  revalidatePath("/", "layout")
  return { ok: true, message: "Your name is saved." }
}

export async function changeEmail(input: EmailChangeInput): Promise<ActionResult> {
  const parsed = emailChangeSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const session = await getSession()
  if (!session) redirect("/log-in")
  if (parsed.data.email === session.profile.email?.toLowerCase()) return { ok: false, fieldErrors: { email: "This is already your email address" } }
  const wait = await overLimit([{ name: "emailChangeUser", key: session.profile.id }])
  if (wait) return { ok: false, message: waitMessage(wait) }
  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ email: parsed.data.email }, { emailRedirectTo: `${siteUrl()}/auth/callback?next=/dashboard` })
  if (error) return { ok: false, message: friendly(error) }
  return { ok: true, message: `We have emailed a link to ${parsed.data.email}. Your email address changes once you open it. If we also email your current address, open that link too.` }
}

export async function changePassword(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const session = await getSession()
  if (!session) redirect("/log-in")
  const wait = await overLimit([{ name: "newPasswordUser", key: session.profile.id }])
  if (wait) return { ok: false, message: waitMessage(wait) }
  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) return { ok: false, message: friendly(error) }
  return { ok: true, message: "Your new password is saved. Use it next time you log in." }
}

/** The second step of changing a phone number from account settings: stays on the page. */
export async function confirmPhoneChange(input: PhoneInput & CodeInput): Promise<ActionResult> {
  const phoneParsed = phoneSchema.safeParse(input)
  const codeParsed = codeSchema.safeParse(input)
  if (!phoneParsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(phoneParsed.error) }
  if (!codeParsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(codeParsed.error) }
  const session = await getSession()
  if (!session) redirect("/log-in")
  const wait = await overLimit([{ name: "phoneVerifyUser", key: session.profile.id }])
  if (wait) return { ok: false, fieldErrors: { code: waitMessage(wait) } }
  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ phone: normalisePhone(phoneParsed.data.phone)!, token: codeParsed.data.code, type: "phone_change" })
  if (error) return { ok: false, fieldErrors: { code: friendly(error) } }
  revalidatePath("/", "layout")
  return { ok: true, message: "Your new number is verified and saved." }
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: "local" })
  ;(await cookies()).delete(LAST_SEEN_COOKIE)
  redirect("/log-in?reason=signed-out")
}
