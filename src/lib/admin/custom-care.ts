import type { Database } from "@/lib/supabase/database.types"
import { ARRANGEMENTS, DURATIONS, RECIPIENTS, STATUSES, STATUS_LABEL, type CustomCareStatus } from "@/lib/validation/custom-care"
import type { QuoteInput } from "@/lib/validation/quote"

// Build your care requests, as the team tracks them: review, quote, and the family's answer. The
// status follows the quote written for it (a database trigger); staff can also move it by hand.

export type CustomCareRow = Database["public"]["Tables"]["custom_care_requests"]["Row"]
export { STATUSES as CUSTOM_CARE_STATUSES, STATUS_LABEL as CUSTOM_CARE_STATUS_LABEL, type CustomCareStatus }

export const CUSTOM_CARE_STATUS_HINT: Record<CustomCareStatus, string> = {
  new: "Not looked at yet.",
  under_review: "A coordinator is looking at it, talking to the family or writing the quote.",
  quote_sent: "The quote has been emailed; waiting for the family.",
  accepted: "The family accepted the quote. It is now a care request.",
  declined: "The family declined the quote.",
  closed: "It did not go ahead. Say why.",
}

export const CUSTOM_CARE_FILTERS = [
  { key: "open", label: "Open", statuses: ["new", "under_review", "quote_sent"] },
  { key: "done", label: "Accepted, declined or closed", statuses: ["accepted", "declined", "closed"] },
] as const satisfies readonly { key: string; label: string; statuses: readonly CustomCareStatus[] }[]

const labelOf = <T extends readonly (readonly [string, string, ...string[]])[]>(list: T, code: string) => list.find((x) => x[0] === code)?.[1] ?? code
export const arrangementLabel = (code: string) => labelOf(ARRANGEMENTS, code)
export const durationLabel = (code: string) => labelOf(DURATIONS, code)
export const recipientLabel = (code: string) => labelOf(RECIPIENTS, code)

/** Usual hours for an arrangement when the family did not give them. */
const DEFAULT_HOURS: Record<string, number> = { day: 8, overnight: 12, live_in: 24, round_the_clock: 24, hospital: 12 }

/**
 * A first draft of the quote from what the family asked for. The coordinator checks every field and
 * sets the price; nothing is sent until they press Send.
 */
export function customCareQuoteDraft(
  r: CustomCareRow,
  services: { code: string; name: string; components?: string[] | null }[],
): Partial<QuoteInput> {
  const wanted = [...r.services].sort().join()
  const pkg = services.find((s) => s.components && [...s.components].sort().join() === wanted)
  const serviceCode = pkg?.code ?? services.find((s) => s.code === r.services[0])?.code ?? ""
  const names = r.services.map((c) => services.find((s) => s.code === c)?.name ?? c)
  const title = `${arrangementLabel(r.arrangement)} for ${recipientLabel(r.recipient).replace(/^A /, "a ").replace(/^Me$/, "you")}`
  return {
    email: r.email,
    fullName: r.full_name,
    serviceCode,
    title: title.slice(0, 120),
    description: [`${arrangementLabel(r.arrangement)}, ${durationLabel(r.duration).toLowerCase()}.`, `Help with: ${names.join(", ")}.`].join(" "),
    startDate: r.start_on ?? "",
    startTime: r.start_time?.slice(0, 5) ?? "08:00",
    hoursPerDay: String(Number(r.hours_per_day ?? DEFAULT_HOURS[r.arrangement] ?? 8)),
    weekdays: r.weekdays.length ? r.weekdays : [0, 1, 2, 3, 4, 5, 6],
    staffNote: r.budget ? `Family's budget: ${r.budget}` : "",
    conversationId: r.conversation_id,
    customCareRequestId: r.id,
  }
}
