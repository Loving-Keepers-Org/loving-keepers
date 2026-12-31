import { z } from "zod"
import { nairaToKobo } from "@/lib/money"

// Custom quotes: care a coordinator prices by hand, for needs the daily, weekly and monthly plans
// don't fit. Checked here for clear messages, and again by the database.

export const QUOTE_STATUSES = ["draft", "sent", "accepted", "declined", "withdrawn"] as const
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]
/** What people see: a sent quote past its expiry day shows as expired. */
export type QuoteShownStatus = QuoteStatus | "expired"

export const QUOTE_STATUS_LABEL: Record<QuoteShownStatus, string> = {
  draft: "Draft",
  sent: "Waiting for the family",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
}

/** Sunday first, as Postgres numbers the days (0 = Sunday). */
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const date = (error: string) => z.string().regex(ISO_DATE, { error })

/** Today in Lagos as YYYY-MM-DD. */
export function lagosToday(now = new Date()) {
  return new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** The care dates in a quote: every date from start to end that falls on one of the chosen days. */
export function quoteCareDays(startDate: string, endDate: string, weekdays: number[]) {
  const days: string[] = []
  if (!ISO_DATE.test(startDate) || !ISO_DATE.test(endDate) || endDate < startDate) return days
  for (let d = startDate; d <= endDate && days.length <= 400; d = addDays(d, 1)) {
    if (weekdays.includes(weekday(d))) days.push(d)
  }
  return days
}

export function quoteShownStatus(q: { status: QuoteStatus; expires_on: string }, today = lagosToday()): QuoteShownStatus {
  return q.status === "sent" && q.expires_on < today ? "expired" : q.status
}

/** "Every day", "Weekdays", or the days listed. A one-day quote has no pattern. */
export function weekdaysLabel(weekdays: number[]) {
  const set = [...new Set(weekdays)].sort()
  if (set.length === 7) return "Every day"
  if (set.join() === "1,2,3,4,5") return "Monday to Friday"
  if (set.join() === "0,6") return "Weekends"
  return set.map((d) => WEEKDAY_SHORT[d]).join(", ")
}

export const quoteSchema = z
  .object({
    email: z.email({ error: "Enter the family's email address" }).max(200),
    fullName: z.string().trim().max(120),
    serviceCode: z.string().regex(/^[a-z_]{2,40}$/, { error: "Choose the service" }),
    title: z.string().trim().min(3, { error: "Give the quote a short title" }).max(120, { error: "Keep the title under 120 characters" }),
    description: z.string().trim().max(4000, { error: "Keep the description under 4,000 characters" }),
    startDate: date("Choose the start date"),
    endDate: date("Choose the last day of care"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Choose the start time" }),
    hoursPerDay: z
      .string()
      .trim()
      .refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 24, { error: "Enter between 1 and 24 hours" }),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1, { error: "Choose at least one day" }).max(7),
    price: z.string().refine((v) => nairaToKobo(v) !== null, { error: "Enter the price in naira" }),
    commissionPercent: z
      .string()
      .trim()
      .refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) <= 50, { error: "Enter a commission from 0 to 50%" }),
    expiresOn: date("Choose when the quote expires"),
    staffNote: z.string().trim().max(2000),
    conversationId: z.uuid().nullable(),
    /** The Build your care request the quote answers, if any. */
    customCareRequestId: z.uuid().nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.endDate < v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "The last day must be on or after the start" })
    else if (v.endDate > addDays(v.startDate, 366)) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Quote at most a year of care" })
    else if (v.endDate !== v.startDate && quoteCareDays(v.startDate, v.endDate, v.weekdays).length === 0)
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "None of these days falls between the start and the last day" })
    if (v.expiresOn > v.startDate) ctx.addIssue({ code: "custom", path: ["expiresOn"], message: "Expire on or before the day care starts" })
  })

export type QuoteInput = z.input<typeof quoteSchema>

/** The row to save, in the database's units. Assumes the input passed quoteSchema. */
export function quoteRow(v: z.output<typeof quoteSchema>) {
  const oneDay = v.startDate === v.endDate
  return {
    email: v.email.trim().toLowerCase(),
    full_name: v.fullName,
    service_code: v.serviceCode,
    title: v.title,
    description: v.description,
    start_date: v.startDate,
    end_date: v.endDate,
    start_time: v.startTime,
    hours_per_day: Number(v.hoursPerDay),
    // A one-day quote is that day, whatever days were ticked.
    weekdays: oneDay ? [weekday(v.startDate)] : [...new Set(v.weekdays)].sort(),
    price_kobo: nairaToKobo(v.price)!,
    commission_bps: Math.round(Number(v.commissionPercent) * 100),
    expires_on: v.expiresOn,
    staff_note: v.staffNote,
    conversation_id: v.conversationId,
    custom_care_request_id: v.customCareRequestId ?? null,
  }
}

/** Field errors keyed by field name, first message each. */
export function quoteProblems(input: QuoteInput) {
  const r = quoteSchema.safeParse(input)
  if (r.success) return {}
  const out: Record<string, string> = {}
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? "form")
    out[k] ??= i.message
  }
  return out
}
