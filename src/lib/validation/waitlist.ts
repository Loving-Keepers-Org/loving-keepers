import { z } from "zod"
import { NIGERIAN_STATES } from "@/lib/nigeria"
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
  area: z.string().trim().min(2, { error: "Enter your town or area" }).max(120),
  services: z.array(z.string().regex(/^[a-z_]{2,40}$/)).min(1, { error: "Choose at least one kind of care" }).max(12),
  experience: z.enum(Object.keys(EXPERIENCE) as [keyof typeof EXPERIENCE], { error: "Choose your experience" }),
  availability: z.array(z.enum(Object.keys(AVAILABILITY) as [keyof typeof AVAILABILITY])).min(1, { error: "Choose when you can work" }),
  note: z.string().trim().max(1000, { error: "Keep it under 1,000 characters" }),
  consent: z.literal(true, { error: "Tick the box so we can contact you" }),
  /** Hidden from people; bots fill it in. */
  website: z.string().max(0).optional(),
  source: z.string().max(80).optional(),
})

export type WaitlistInput = z.infer<typeof waitlistSchema>
