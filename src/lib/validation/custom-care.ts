import { z } from "zod"
import { normalisePhone } from "@/lib/phone"
import { AGE_BANDS } from "./caregiver"

// Build your care (/build-your-care): families describe the care they need in their own way. Care
// that fits a standard plan is pointed to the booking flow; the rest goes to a coordinator for a
// custom quote. The database checks the same codes (migration 20261231000018).

export const RECIPIENTS = [
  ["parent", "A parent or older relative"],
  ["child", "A child"],
  ["new_mother", "A new mother and baby"],
  ["me", "Me"],
  ["other", "Someone else"],
] as const
export type Recipient = (typeof RECIPIENTS)[number][0]

export const ARRANGEMENTS = [
  ["day", "Daytime visits", "A caregiver comes for set hours and goes home"],
  ["overnight", "Overnight", "A caregiver stays through the night"],
  ["live_in", "Live-in", "A caregiver lives in the home, with agreed rest time"],
  ["round_the_clock", "Round-the-clock", "Day and night cover, from two or more caregivers in shifts"],
  ["hospital", "Hospital stay", "Bedside company and practical help in hospital"],
] as const
export type CareArrangement = (typeof ARRANGEMENTS)[number][0]

export const DURATIONS = [
  ["one_off", "Once, or a few days"],
  ["few_weeks", "A few weeks"],
  ["ongoing", "Ongoing, month to month"],
  ["not_sure", "Not sure yet"],
] as const
export type Duration = (typeof DURATIONS)[number][0]

export const GENDERS = [
  ["any", "No preference"],
  ["female", "Female"],
  ["male", "Male"],
] as const

export const CONTACT_METHODS = [
  ["phone", "Phone call"],
  ["whatsapp", "WhatsApp"],
  ["email", "Email"],
] as const

export const STATUSES = ["new", "under_review", "quote_sent", "accepted", "declined", "closed"] as const
export type CustomCareStatus = (typeof STATUSES)[number]
export const STATUS_LABEL: Record<CustomCareStatus, string> = {
  new: "New",
  under_review: "Under review",
  quote_sent: "Quote sent",
  accepted: "Accepted",
  declined: "Declined",
  closed: "Closed",
}

/** Arrangements with set days and hours. The others are worked out with a coordinator. */
const SCHEDULED: readonly CareArrangement[] = ["day", "overnight"]
export const isScheduled = (a: string) => (SCHEDULED as readonly string[]).includes(a)

const codes = <T extends readonly (readonly [string, ...string[]])[]>(list: T) => list.map((x) => x[0]) as [T[number][0], ...T[number][0][]]
const text = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max.toLocaleString("en-NG")} characters` })
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export const customCareSchema = z
  .object({
    services: z.array(z.string().regex(/^[a-z_]{2,40}$/)).min(1, { error: "Choose at least one kind of help" }).max(10),
    recipient: z.enum(codes(RECIPIENTS), { error: "Choose who the care is for" }),
    ageBand: z.enum(AGE_BANDS, { error: "Choose their age group" }),
    location: z.string().trim().min(2, { error: "Enter the town or area" }).max(120),
    arrangement: z.enum(codes(ARRANGEMENTS), { error: "Choose the kind of arrangement" }),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    startTime: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, { error: "Choose a start time" }),
    hoursPerDay: z.string().trim(),
    duration: z.enum(codes(DURATIONS), { error: "Choose how long you need care" }),
    startOn: z.string().refine((v) => v === "" || ISO_DATE.test(v), { error: "Choose a date" }),
    caregiverGender: z.enum(codes(GENDERS)),
    languages: text(200),
    experience: text(500),
    careNeeds: z.string().trim().min(10, { error: "Tell us a little about the help they need" }).max(2000, { error: "Keep it under 2,000 characters" }),
    budget: text(120),
    other: text(1000),
    fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
    email: z.email({ error: "Enter an email address we can reply to" }).max(200),
    phone: z
      .string()
      .trim()
      .min(1, { error: "Enter your phone number" })
      .refine((v) => normalisePhone(v) !== null, { error: "Check the phone number and its country code" }),
    contactMethod: z.enum(codes(CONTACT_METHODS)),
    abroad: z.boolean(),
    consent: z.literal(true, { error: "Tick the box to send your request" }),
    guestToken: z.string().max(64).optional(),
    /** Hidden from people; bots fill it in. */
    website: z.string().max(0).optional(),
  })
  .superRefine((v, ctx) => {
    if (!isScheduled(v.arrangement)) return
    if (!v.weekdays.length) ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Choose the days you need care" })
    if (!v.startTime) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Choose a start time" })
    const h = Number(v.hoursPerDay)
    if (!/^\d{1,2}(\.5)?$/.test(v.hoursPerDay) || h < 1 || h > 24) ctx.addIssue({ code: "custom", path: ["hoursPerDay"], message: "Enter between 1 and 24 hours" })
  })

export type CustomCareInput = z.input<typeof customCareSchema>
export type CustomCareData = z.output<typeof customCareSchema>

/** The database row for a checked request (without who sent it from where). */
export function customCareRow(d: CustomCareData) {
  const scheduled = isScheduled(d.arrangement)
  return {
    full_name: d.fullName,
    email: d.email.trim().toLowerCase(),
    phone: normalisePhone(d.phone) ?? d.phone,
    contact_method: d.contactMethod,
    abroad: d.abroad,
    recipient: d.recipient,
    age_band: d.ageBand,
    location: d.location,
    services: [...new Set(d.services)],
    arrangement: d.arrangement,
    weekdays: [...new Set(d.weekdays)].sort(),
    start_time: scheduled && d.startTime ? d.startTime : null,
    hours_per_day: scheduled && d.hoursPerDay ? Number(d.hoursPerDay) : null,
    duration: d.duration,
    start_on: d.startOn || null,
    caregiver_gender: d.caregiverGender,
    languages: d.languages,
    experience: d.experience,
    care_needs: d.careNeeds,
    budget: d.budget,
    other: d.other,
  }
}

type Offer = {
  services: { code: string }[]
  carePackages: { code: string; components: string[] }[]
  packages: { serviceCode: string | null; kind: "shift" | "weekly" | "monthly"; days: number; hours: number }[]
}

/**
 * Does the care fit a standard plan? Daytime care of up to a plan's hours, for one service or for
 * exactly the services in a care package: one day, or 5 days a week for weeks or months. Returns
 * the service (or package) to book, or null when a coordinator should quote it.
 */
export function standardFit(
  d: Pick<CustomCareInput, "services" | "arrangement" | "weekdays" | "hoursPerDay" | "duration">,
  offer: Offer,
): string | null {
  if (d.arrangement !== "day" || !d.services.length) return null
  const wanted = [...new Set(d.services)].sort()
  const code =
    wanted.length === 1
      ? offer.services.find((s) => s.code === wanted[0])?.code
      : offer.carePackages.find((p) => [...p.components].sort().join() === wanted.join())?.code
  if (!code) return null
  const hours = Number(d.hoursPerDay)
  const days = new Set(d.weekdays).size
  const plans = offer.packages.filter((p) => p.serviceCode === code && hours > 0 && hours <= p.hours)
  const fits = plans.some((p) =>
    p.kind === "shift" ? d.duration === "one_off" && days <= 1 : d.duration !== "one_off" && days === p.days,
  )
  return fits ? code : null
}
