import { z } from "zod"
import { consentSchema, quoteArgs, recipientSchema, requestSchema } from "./family"
import { includesSpecialNeeds } from "@/lib/care-packages"

export const ARRANGEMENTS = ["day", "overnight", "live_in"] as const
export type Arrangement = (typeof ARRANGEMENTS)[number]

/** The kinds of help a family can tick; stored on the request so coordinators can match at a glance. */
export const CARE_NEEDS = ["mobility", "personal_care", "communication", "training"] as const
export type CareNeed = (typeof CARE_NEEDS)[number]
export const CARE_NEED_LABEL: Record<CareNeed, string> = {
  mobility: "Help moving around",
  personal_care: "Personal care, such as washing, dressing or toileting",
  communication: "Communication or behavioural support",
  training: "A caregiver with specific training or experience",
}

export const CONTACT_METHODS = ["phone", "whatsapp", "email"] as const
export type ContactMethod = (typeof CONTACT_METHODS)[number]
export const CONTACT_METHOD_LABEL: Record<ContactMethod, string> = { phone: "Phone call", whatsapp: "WhatsApp", email: "Email" }

export const GENDERS = ["female", "male"] as const
export const GENDER_LABEL: Record<(typeof GENDERS)[number], string> = { female: "Female", male: "Male" }

// The public booking flow (/book): a visitor fills in the whole request without an account and
// signs in only to send it. The draft is checked step by step in the browser and again, whole, on
// the server, with the same rules as the family portal's forms.

const care = z.object({
  serviceCode: z.string().min(1, { error: "Choose a service" }),
  mode: z.enum(["hourly", "package"]),
  /** Care is booked by the day, week or month: a plan is always chosen. */
  packageCode: z.string().min(1, { error: "Choose daily, weekly or monthly care" }),
  packageKind: z.enum(["", "shift", "weekly", "monthly"]),
  packageDays: z.number().int(),
  /** Only for the price shown while booking: cards from abroad pay the higher fee. */
  abroad: z.boolean(),
  /**
   * Standard prices cover daytime care. Overnight care is quoted separately and live-in care goes
   * through custom placement, so only daytime care continues here.
   */
  arrangement: z
    .enum(ARRANGEMENTS)
    .catch("day")
    .refine((v) => v === "day", { error: "Overnight and live-in care are arranged separately. Use the link above." }),
})

const when = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose a date" }),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Choose a start time" }),
  hours: z.coerce.number({ error: "Enter the number of hours" }).int({ error: "Use whole hours" }).min(1).max(24),
  weekdays: z.array(z.number().int().min(0).max(6)),
})

const who = recipientSchema.pick({
  name: true,
  ageBand: true,
  areaId: true,
  address: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
}).extend({
  /** Where a chosen address suggestion is on the map; null when the address was typed by hand. */
  lat: z.number().nullable().catch(null),
  lng: z.number().nullable().catch(null),
  /** Who they are to the person booking; only shapes the form (labels, likely consent), not saved. */
  relationship: z.enum(["", "mum", "dad", "child", "me", "other"]).catch(""),
  /** Only when it matters for the care; empty when not given. */
  gender: z.enum(["", ...GENDERS]).catch(""),
})

const details = z.object({
  basis: z.enum(["recipient_consent", "parent_or_guardian", "legal_authority"], { error: "Choose how consent was given" }),
  consentBy: z.string().trim().min(2, { error: "Enter the name of the person who gave consent" }).max(120),
  duties: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }),
  notes: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }),
  careNeeds: z.array(z.enum(CARE_NEEDS)).catch([]),
  /** Special-needs requests only: saved to the person's Support Passport. */
  communication: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }).catch(""),
  routines: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }).catch(""),
})

const confirmation = z.object({
  contactMethod: z.enum(CONTACT_METHODS, { error: "Choose how we should contact you" }),
  confirm: z.literal(true, { error: "Tick the box to confirm" }),
})

/**
 * Checks across fields that the step schemas cannot make on their own. Used by the browser on each
 * step (zod skips refinements while other fields fail) and by the full schema on the server.
 */
export function crossFieldProblems(d: { serviceCode?: string; communication?: string; routines?: string }): Record<string, string> {
  if (includesSpecialNeeds(d.serviceCode) && !(d.communication ?? "").trim() && !(d.routines ?? "").trim()) {
    return { communication: "Tell us how they communicate or about their daily routines" }
  }
  return {}
}

/** The fields each step owns, in order: the care and its timing, the person, then check and send. */
export const BOOKING_STEPS = [
  { key: "care", title: "Care", schema: care.extend(when.shape) },
  { key: "who", title: "About them", schema: who.extend(details.shape) },
  { key: "send", title: "Send", schema: confirmation },
] as const

export const bookingDraftSchema = care
  .extend(when.shape)
  .extend(who.shape)
  .extend(details.shape)
  .extend(confirmation.shape)
  .superRefine((v, ctx) => {
    // Care is booked by the day, week or month; hourly bookings are no longer offered.
    if (v.mode !== "package" || !v.packageCode) ctx.addIssue({ code: "custom", path: ["packageCode"], message: "Choose daily, weekly or monthly care" })
    if (v.mode === "package" && (v.packageKind === "weekly" || v.packageKind === "monthly") && v.weekdays.length !== v.packageDays) {
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: `Choose ${v.packageDays} days of the week` })
    }
    for (const [path, message] of Object.entries(crossFieldProblems(v))) ctx.addIssue({ code: "custom", path: [path], message })
    const consent = consentSchema.safeParse({ ageBand: v.ageBand, basis: v.basis, consentBy: v.consentBy, confirm: v.confirm })
    if (!consent.success) for (const i of consent.error.issues) ctx.addIssue({ code: "custom", path: i.path, message: i.message })
  })

export type BookingDraft = z.input<typeof bookingDraftSchema>

/** Which step a field belongs to, so a server error can send the person back to it. */
export function stepOfField(field: string): number {
  const i = BOOKING_STEPS.findIndex((s) => field in s.schema.shape)
  return i < 0 ? BOOKING_STEPS.length - 1 : i
}

/** The request part of a draft, in the family portal's request shape. */
export function requestFromDraft(d: z.output<typeof bookingDraftSchema>, recipientId: string) {
  return requestSchema.parse({
    recipientId,
    serviceCode: d.serviceCode,
    mode: d.mode,
    packageCode: d.packageCode,
    packageKind: d.packageKind,
    packageDays: d.packageDays,
    startDate: d.startDate,
    startTime: d.startTime,
    hours: d.hours,
    weekdays: d.weekdays,
    duties: d.duties,
    notes: d.notes,
  })
}

export const quoteArgsFromDraft = quoteArgs
