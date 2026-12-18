import { z } from "zod"
import { normalisePhone } from "@/lib/phone"

// Shared by the browser (React Hook Form) and the server actions.

const email = z.email({ error: "Enter an email address like name@example.com" }).trim().toLowerCase()

const phone = z
  .string()
  .trim()
  .min(1, { error: "Enter your mobile number" })
  .refine((v) => normalisePhone(v) !== null, {
    error: "Enter a Nigerian mobile number, or start with + and your country code",
  })

export const PASSWORD_MIN = 10

const newPassword = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters` })
  .max(72, { error: "Use 72 characters or fewer" })

// Bot checks on the public forms: a field people never see (bots fill it in) and, when Turnstile is
// switched on, its token. Neither is shown as an error; the server decides.
const botFields = {
  trap: z.string().max(200).optional(),
  captchaToken: z.string().max(4096).optional(),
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
})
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
