import { z } from "zod"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { isLga } from "@/lib/nigeria-lgas"
import { normalisePhone } from "@/lib/phone"

// The caregiver waitlist form (/join). Checked in the browser and again on the server.

export const EXPERIENCE = {
  none: "None yet, but I'm ready to learn",
  under_1: "Less than a year",
  "1_2": "1 to 2 years",
  "3_5": "3 to 5 years",
  "6_plus": "6 years or more",
} as const

export const AVAILABILITY = {
  weekdays: "Weekdays",
  weekends: "Weekends",
  nights: "Nights",
  live_in: "Live-in",
} as const

/** Has the certificate, or is willing to get one. */
export const CERT_ANSWERS = [
  ["has", "Yes, I have one"],
  ["willing", "No, but I'm willing to get one"],
  ["no", "No, and I don't plan to"],
] as const
export type CertAnswer = (typeof CERT_ANSWERS)[number][0]
/** Short labels for the admin list. */
export const CERT_ANSWER_SHORT: Record<CertAnswer, string> = { has: "Has it", willing: "Willing", no: "No" }

export const CERTIFICATES = [
  { key: "caregiverCertificate", column: "caregiver_certificate", label: "Caregiver certificate", short: "Caregiver cert.", hint: "A certificate from a caregiving or care assistant course." },
  {
    key: "blsCertificate",
    column: "bls_certificate",
    label: "Basic Life Support (BLS) certificate",
    short: "BLS",
    hint: "From a first aid or BLS course, such as one run by the Red Cross or a hospital.",
  },
  { key: "policeCertificate", column: "police_certificate", label: "Police character certificate", short: "Police cert.", hint: "From the Nigeria Police Force." },
] as const

const certAnswer = (label: string) => z.enum(["has", "willing", "no"], { error: `Answer the question about the ${label}` })

export const waitlistSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  phone: z
    .string()
    .trim()
    .min(1, { error: "Enter your mobile number" })
    .refine((v) => normalisePhone(v) !== null, { error: "Check the mobile number and its country code" }),
  whatsapp: z.boolean(),
  email: z.union([z.literal(""), z.email({ error: "Check the email address" }).max(200)]),
  state: z.enum(NIGERIAN_STATES, { error: "Choose your state" }),
  /** One of the state's local government areas. */
  area: z.string().trim().min(2, { error: "Choose your local government area" }).max(120),
  services: z.array(z.string().regex(/^[a-z_]{2,40}$/)).min(1, { error: "Choose at least one kind of care" }).max(12),
  experience: z.enum(Object.keys(EXPERIENCE) as [keyof typeof EXPERIENCE], { error: "Choose your experience" }),
  availability: z.array(z.enum(Object.keys(AVAILABILITY) as [keyof typeof AVAILABILITY])).min(1, { error: "Choose when you can work" }),
  caregiverCertificate: certAnswer("caregiver certificate"),
  blsCertificate: certAnswer("BLS certificate"),
  policeCertificate: certAnswer("police character certificate"),
  note: z.string().trim().max(1000, { error: "Keep it under 1,000 characters" }),
  consent: z.literal(true, { error: "Tick the box so we can contact you" }),
  /** Hidden from people; bots fill it in. */
  website: z.string().max(0).optional(),
  source: z.string().max(80).optional(),
}).refine((v) => !v.state || isLga(v.state, v.area), { error: "Choose your local government area", path: ["area"] })

export type WaitlistInput = z.infer<typeof waitlistSchema>
