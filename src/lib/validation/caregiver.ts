import { z } from "zod"
import { normalisePhone } from "@/lib/phone"

// Caregiver application rules, shared by the browser forms and the server actions.

export const AGE_BANDS = ["infant", "child", "teen", "adult", "older_adult"] as const
export const AGE_BAND_LABEL: Record<(typeof AGE_BANDS)[number], string> = {
  infant: "Babies (under 2)",
  child: "Children (2 to 12)",
  teen: "Teenagers (13 to 17)",
  adult: "Adults (18 to 64)",
  older_adult: "Older adults (65 and over)",
}

export const LANGUAGES = ["English", "Yoruba", "Igbo", "Hausa", "Nigerian Pidgin"] as const
export const TRAVEL_RADII_KM = [3, 5, 10, 15, 20, 25, 30] as const
export const MIN_AGE = 18
export const MAX_SLOTS_PER_DAY = 2

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now)
}

export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number)
  const [ty, tm, td] = today.split("-").map(Number)
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a full date" })

export const aboutSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  dateOfBirth: isoDate.refine((d) => ageOn(d, lagosToday()) >= MIN_AGE, {
    error: `You must be at least ${MIN_AGE} to work with Loving Keepers`,
  }).refine((d) => ageOn(d, lagosToday()) <= 90, { error: "Check the year of your date of birth" }),
  homeAreaId: z.uuid({ error: "Choose the local government area you live in" }),
  languages: z.array(z.string().trim().min(1).max(40)).min(1, { error: "Choose at least one language" }).max(8),
  yearsExperience: z.coerce
    .number({ error: "Enter a number of years" })
    .int({ error: "Use whole years" })
    .min(0, { error: "Enter 0 or more" })
    .max(60, { error: "Check the number of years" }),
  ageGroups: z.array(z.enum(AGE_BANDS)).min(1, { error: "Choose at least one age group" }),
  bio: z.string().trim().max(1000, { error: "Keep it under 1,000 characters" }),
})
export type AboutInput = z.input<typeof aboutSchema>

export const servicesSchema = z.object({
  serviceCodes: z.array(z.string().min(1)).min(1, { error: "Choose at least one service" }),
  travelRadiusKm: z.coerce.number().refine((n) => (TRAVEL_RADII_KM as readonly number[]).includes(n), {
    error: "Choose how far you can travel",
  }),
})
export type ServicesInput = z.input<typeof servicesSchema>

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, { error: "Choose a time" })

/** Minutes since midnight; "24:00" is the end of the day. */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + m
}

export const availabilitySchema = z
  .object({
    slots: z
      .array(z.object({ weekday: z.number().int().min(0).max(6), start: time, end: time }))
      .max(7 * MAX_SLOTS_PER_DAY),
  })
  .superRefine(({ slots }, ctx) => {
    slots.forEach((s, i) => {
      if (toMinutes(s.end) <= toMinutes(s.start)) {
        ctx.addIssue({ code: "custom", path: ["slots", i], message: "The end time must be after the start time" })
      }
    })
    for (let day = 0; day < 7; day++) {
      const daySlots = slots
        .map((s, i) => ({ ...s, i }))
        .filter((s) => s.weekday === day)
        .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
      if (daySlots.length > MAX_SLOTS_PER_DAY) {
        ctx.addIssue({ code: "custom", path: ["slots", daySlots[0].i], message: `Up to ${MAX_SLOTS_PER_DAY} times a day` })
      }
      for (let k = 1; k < daySlots.length; k++) {
        if (toMinutes(daySlots[k].start) < toMinutes(daySlots[k - 1].end)) {
          ctx.addIssue({ code: "custom", path: ["slots", daySlots[k].i], message: "These times overlap" })
        }
      }
    }
  })
export type AvailabilityInput = z.infer<typeof availabilitySchema>

export const blockSchema = z
  .object({
    startsOn: isoDate,
    endsOn: isoDate,
    reason: z.string().trim().max(200).optional().default(""),
  })
  .refine((b) => b.startsOn >= lagosToday(), { error: "Choose today or a later date", path: ["startsOn"] })
  .refine((b) => b.endsOn >= b.startsOn, { error: "The last day must be on or after the first day", path: ["endsOn"] })
export type BlockInput = z.input<typeof blockSchema>

export const referenceSchema = z.object({
  name: z.string().trim().min(2, { error: "Enter their full name" }).max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => normalisePhone(v) !== null, { error: "Enter a mobile number we can call" }),
  relationship: z.string().trim().min(2, { error: "Say how you know them, for example former employer" }).max(80),
})
export type ReferenceInput = z.input<typeof referenceSchema>

export const DOCUMENT_TYPES = ["id", "caregiver_certificate", "bls_certificate", "certificate", "police_certificate", "other"] as const
export const DOCUMENT_LABEL: Record<(typeof DOCUMENT_TYPES)[number] | "reference", string> = {
  id: "Government ID",
  caregiver_certificate: "Caregiver certificate",
  bls_certificate: "Basic Life Support certificate",
  certificate: "Other certificate",
  police_certificate: "Police character certificate",
  reference: "Reference letter",
  other: "Other document",
}
export const DOCUMENT_MIME = ["application/pdf", "image/jpeg", "image/png"] as const
export const PHOTO_MIME = ["image/jpeg", "image/png", "image/webp"] as const

export const uploadRequestSchema = z.object({
  type: z.enum(DOCUMENT_TYPES),
  contentType: z.enum(DOCUMENT_MIME, { error: "Upload a PDF, JPG or PNG file" }),
  size: z.number().int().positive(),
})

export const bankDetailsSchema = z.object({
  bankCode: z.string().trim().min(2, { error: "Choose your bank" }).max(20),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, { error: "Enter your 10-digit account number (NUBAN)" }),
})
export type BankDetailsInput = z.input<typeof bankDetailsSchema>
