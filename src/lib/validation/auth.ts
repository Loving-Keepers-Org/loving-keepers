import { z } from "zod"
import { normalisePhone } from "@/lib/phone"
import { PASSWORD_MAX, PASSWORD_MIN, isCommon } from "./password"

// Shared by the browser (React Hook Form) and the server actions.

const email = z.email({ error: "Enter an email address like name@example.com" }).trim().toLowerCase()

const phone = z
  .string()
  .trim()
  .min(1, { error: "Enter your mobile number" })
  .refine((v) => normalisePhone(v) !== null, {
    error: "Check the mobile number and its country code",
  })

export { PASSWORD_MIN } from "./password"

const newPassword = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters` })
  .max(PASSWORD_MAX, { error: `Use ${PASSWORD_MAX} characters or fewer` })
  .refine((v) => /\p{L}/u.test(v), { error: "Add at least one letter" })
  .refine((v) => /[\p{N}\p{P}\p{S}]/u.test(v), { error: "Add at least one number or symbol" })
  .refine((v) => !isCommon(v), { error: "This password is too common. Choose one that is harder to guess" })

// Bot checks on the public forms: a field people never see (bots fill it in) and, when Turnstile is
// switched on, its token. Neither is shown as an error; the server decides.
const botFields = {
  trap: z.string().max(200).optional(),
  captchaToken: z.string().max(4096).optional(),
}

/** True if the password contains the part of the email before the @ (4 letters or more). */
export function containsEmailName(password: string, email: string) {
  const name = email.split("@")[0]?.toLowerCase() ?? ""
  return name.length >= 4 && password.toLowerCase().includes(name)
}

export const signUpSchema = z.object({
  ...botFields,
  role: z.enum(["family", "caregiver"]),
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  email,
  phone,
  country: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, { error: "Choose the country you live in" }),
  password: newPassword,
  /** Where to go once the email is confirmed, e.g. back to a booking in progress. */
  next: z.string().optional(),
}).refine((v) => !containsEmailName(v.password, v.email), { error: "Do not use your email address in your password", path: ["password"] })
export type SignUpInput = z.infer<typeof signUpSchema>

// /welcome: what an account made with Google still needs.
export const accountSetupSchema = z.object({
  role: z.enum(["family", "caregiver"], { error: "Choose one" }),
  next: z.string().optional(),
  phone,
  country: signUpSchema.shape.country,
})
export type AccountSetupInput = z.infer<typeof accountSetupSchema>

export const logInSchema = z.object({
  ...botFields,
  email,
  password: z.string().min(1, { error: "Enter your password" }),
  next: z.string().optional(),
})
export type LogInInput = z.infer<typeof logInSchema>

export const forgotPasswordSchema = z.object({ ...botFields, email })
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

// Account settings.
export const nameSchema = z.object({ fullName: signUpSchema.shape.fullName })
export type NameInput = z.infer<typeof nameSchema>
export const emailChangeSchema = z.object({ email })
export type EmailChangeInput = z.infer<typeof emailChangeSchema>

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: "The passwords do not match", path: ["confirm"] })
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

export const phoneSchema = z.object({ phone })
export type PhoneInput = z.infer<typeof phoneSchema>

export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { error: "Enter the 6-digit code" }),
})
export type CodeInput = z.infer<typeof codeSchema>

/** What every auth server action returns to its form. */
export type ActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string>
}

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form")
    out[key] ??= issue.message
  }
  return out
}
