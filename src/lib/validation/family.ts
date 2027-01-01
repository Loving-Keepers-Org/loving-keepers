import { z } from "zod"
import { normalisePhone } from "@/lib/phone"
import { AGE_BANDS, LANGUAGES } from "./caregiver"

// Family portal rules, shared by the browser forms and the server actions.

export { AGE_BANDS, AGE_BAND_LABEL, LANGUAGES } from "./caregiver"

const phone = z
  .string()
  .trim()
  .refine((v) => normalisePhone(v) !== null, { error: "Enter a mobile number, like 0803 123 4567 or +44 7700 900123" })
  .transform((v) => normalisePhone(v)!)

const notes = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max.toLocaleString("en")} characters` })

export const recipientSchema = z.object({
  name: z.string().trim().min(2, { error: "Enter their name" }).max(80),
  ageBand: z.enum(AGE_BANDS, { error: "Choose their age group" }),
  address: z.string().trim().min(6, { error: "Enter the house number and street" }).max(300),
  areaId: z.uuid({ error: "Choose the local government area" }),
  /** The map pin for the front door; null when there is none. */
  lat: z.number().min(4).max(14).nullable().optional().catch(null),
  lng: z.number().min(2.6).max(14.7).nullable().optional().catch(null),
  healthNotes: notes(2000),
  mobilityNotes: notes(2000),
  routines: notes(2000),
  languages: z.array(z.enum(LANGUAGES)).max(LANGUAGES.length),
  emergencyContactName: z.string().trim().min(2, { error: "Enter the emergency contact's name" }).max(80),
  emergencyContactPhone: phone,
})
export type RecipientInput = z.input<typeof recipientSchema>

export const CONSENT_BASES = ["recipient_consent", "parent_or_guardian", "legal_authority"] as const
export const CONSENT_BASIS_LABEL: Record<(typeof CONSENT_BASES)[number], string> = {
  recipient_consent: "They agreed to this care themselves",
  parent_or_guardian: "I am (or the person consenting is) their parent or guardian",
  legal_authority: "The person consenting has legal authority to arrange care for them",
}
const CHILD_BANDS = ["infant", "child", "teen"] as const

export const consentSchema = z
  .object({
    ageBand: z.enum(AGE_BANDS),
    basis: z.enum(CONSENT_BASES, { error: "Choose how consent was given" }),
    consentBy: z.string().trim().min(2, { error: "Enter the name of the person who gave consent" }).max(120),
    confirm: z.literal(true, { error: "Confirm that this is true" }),
  })
  .refine((v) => !(CHILD_BANDS as readonly string[]).includes(v.ageBand) || v.basis !== "recipient_consent", {
    path: ["basis"],
    error: "For a child, a parent, guardian or person with legal authority gives consent",
  })
export type ConsentInput = z.input<typeof consentSchema>

export const PASSPORT_FIELDS = [
  { key: "communication", label: "How they communicate", hint: "Words, signs, pictures or devices they use, and how they show they need something." },
  { key: "routines", label: "Daily routines", hint: "Meals, naps, toileting, bedtime and anything that must happen in a set order." },
  { key: "sensory", label: "Sensory needs", hint: "Noise, light, touch or textures they find hard, and what helps." },
  { key: "triggers", label: "What upsets them, and what calms them", hint: "Early signs they are getting upset, and the steps that help them settle." },
  { key: "mobility", label: "Moving around and personal care", hint: "Help they need to walk, transfer, wash, dress or eat." },
  { key: "appointments", label: "Regular appointments and therapies", hint: "Where, when and what the caregiver needs to know." },
  { key: "do_not_do", label: "Please never", hint: "Things the caregiver must not do, for example foods, words or activities to avoid." },
] as const
export type PassportKey = (typeof PASSPORT_FIELDS)[number]["key"]

export const passportSchema = z
  .object(Object.fromEntries(PASSPORT_FIELDS.map((f) => [f.key, notes(2000)])) as Record<PassportKey, ReturnType<typeof notes>>)
  .refine((v) => v.communication.length > 0 || v.routines.length > 0, {
    path: ["communication"],
    error: "Fill in at least how they communicate or their daily routines",
  })
export type PassportInput = z.input<typeof passportSchema>

export const contactSchema = z
  .object({
    // Email is how an invitation is matched to an account, so it is required for now. Phone is kept
    // for admins and for text invitations once an SMS provider is chosen.
    email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter their email address, like name@example.com" })),
    phone: z.string().trim(),
    canManage: z.boolean(),
    confirm: z.literal(true, { error: "Confirm you have agreement to share updates with this person" }),
  })
  .refine((v) => v.phone === "" || normalisePhone(v.phone) !== null, { path: ["phone"], error: "Enter a valid mobile number" })
export type ContactInput = z.input<typeof contactSchema>

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose a date" })
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Choose a start time" })

export const requestSchema = z
  .object({
    recipientId: z.uuid({ error: "Choose who the care is for" }),
    serviceCode: z.string().min(1, { error: "Choose a service" }),
    mode: z.enum(["hourly", "package"]),
    /** Care is booked by the day, week or month: a plan is always chosen. */
    packageCode: z.string().min(1, { error: "Choose daily, weekly or monthly care" }),
    packageKind: z.enum(["", "shift", "weekly", "monthly"]),
    packageDays: z.number().int(),
    startDate: isoDate,
    startTime: time,
    hours: z.coerce.number({ error: "Enter the number of hours" }).int({ error: "Use whole hours" }).min(1).max(24),
    weekdays: z.array(z.number().int().min(0).max(6)),
    duties: notes(2000),
    notes: notes(2000),
  })
  // Hourly bookings are no longer offered.
  .refine((v) => v.mode === "package", { path: ["packageCode"], error: "Choose daily, weekly or monthly care" })
  .refine((v) => v.mode !== "package" || v.packageKind === "shift" || v.packageKind === "" || v.weekdays.length === v.packageDays, {
    path: ["weekdays"],
    error: "Choose the days of the week",
  })
export type RequestInput = z.input<typeof requestSchema>

/** The arguments the database functions take for a quote, from the form's current values. */
export function quoteArgs(v: Pick<RequestInput, "serviceCode" | "mode" | "packageCode" | "packageKind" | "hours" | "weekdays"> & { startDate?: string }) {
  const pkg = v.mode === "package" && v.packageCode ? v.packageCode : null
  // Nulls are sent explicitly: the database function has no defaults for these. The generated
  // types don't model SQL null arguments, hence the casts.
  return {
    p_service_code: v.serviceCode,
    p_package_code: pkg as string,
    p_hours: (pkg ? null : Number(v.hours)) as number,
    p_weekdays: (pkg && v.packageKind !== "shift" ? v.weekdays : null) as number[],
    // Weekend and holiday rates depend on the dates; without a start date they are left out.
    ...(/^\d{4}-\d{2}-\d{2}$/.test(v.startDate ?? "") ? { p_start_date: v.startDate } : {}),
  }
}

export const WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
]

export const REQUEST_STATUS_LABEL = {
  requested: "Finding caregivers",
  shortlisted: "Choose your caregiver",
  booked: "Caregiver chosen",
  no_match: "No caregiver found",
  cancelled: "Cancelled",
} as const
