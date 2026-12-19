import { z } from "zod"
import { consentSchema, quoteArgs, recipientSchema, requestSchema } from "./family"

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
})

const details = z.object({
  basis: z.enum(["recipient_consent", "parent_or_guardian", "legal_authority"], { error: "Choose how consent was given" }),
  consentBy: z.string().trim().min(2, { error: "Enter the name of the person who gave consent" }).max(120),
  duties: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }),
  notes: z.string().trim().max(2000, { error: "Keep it under 2,000 characters" }),
})

const confirmation = z.object({
  confirm: z.literal(true, { error: "Tick to confirm this is true" }),
})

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
