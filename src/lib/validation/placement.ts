import { z } from "zod"
import { normalisePhone } from "@/lib/phone"

// The custom caregiver placement enquiry (/custom-placement), from the handover document. It is an
// enquiry only: nothing is confirmed until the team has reviewed it.

export const ARRANGEMENTS = {
  long_term: "Long-term",
  live_in: "Live-in",
  direct_employment: "Direct employment",
} as const

export type Arrangement = keyof typeof ARRANGEMENTS

const text = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max.toLocaleString("en-NG")} characters` })

export const placementSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  phone: z
    .string()
    .trim()
    .min(1, { error: "Enter your phone number" })
    .refine((v) => normalisePhone(v) !== null, { error: "Check the phone number and its country code" }),
  email: z.email({ error: "Enter an email address we can reply to" }).max(200),
  familyLocation: z.string().trim().min(2, { error: "Enter where your family is" }).max(120),
  assignmentLocation: z.string().trim().min(2, { error: "Enter where the caregiver will work" }).max(120),
  caregiverType: z.string().trim().min(2, { error: "Say what type of caregiver you need" }).max(200),
  careNeeds: z.string().trim().min(10, { error: "Tell us about the care needs and duties" }).max(2000),
  arrangements: z.array(z.enum(Object.keys(ARRANGEMENTS) as [Arrangement, ...Arrangement[]])).min(1, { error: "Choose at least one" }),
  relocation: z.enum(["yes", "no", "not_sure"], { error: "Say whether relocation is needed" }),
  schedule: z.string().trim().min(2, { error: "Describe the working hours, schedule and rest days" }).max(500),
  startDate: z.string().trim().min(2, { error: "Say when you would like the caregiver to start" }).max(60),
  training: text(500),
  accommodation: text(500),
  salary: text(120),
  caregivers: z.coerce.number({ error: "Enter a number" }).int({ error: "Enter a whole number" }).min(1, { error: "At least 1" }).max(20, { error: "For more than 20, tell us in the message" }),
  other: text(1000),
  consent: z.literal(true, { error: "Tick the box to send your enquiry" }),
  guestToken: z.string().max(64).optional(),
  /** Hidden from people; bots fill it in. */
  website: z.string().max(0).optional(),
})

export type PlacementInput = z.input<typeof placementSchema>
