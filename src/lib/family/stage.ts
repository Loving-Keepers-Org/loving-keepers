import type { Database } from "@/lib/supabase/database.types"

// One progress line for a care request, from the moment it is sent to the end of the booking.
// The database keeps the request and the booking apart; families and admins see this.

type RequestStatus = Database["public"]["Enums"]["request_status"]
type BookingStatus = Database["public"]["Enums"]["booking_status"]

export type Stage =
  | "received"
  | "under_review"
  | "info_needed"
  | "choose"
  | "awaiting_payment"
  | "confirmed"
  | "in_progress"
  | "care_finished"
  | "issue"
  | "completed"
  | "no_match"
  | "cancelled"

export const STAGE_LABEL: Record<Stage, string> = {
  received: "Received",
  under_review: "Under review",
  info_needed: "More information needed",
  choose: "Choose your caregiver",
  awaiting_payment: "Awaiting payment",
  confirmed: "Booking confirmed",
  in_progress: "Care in progress",
  care_finished: "Care finished",
  issue: "We are looking into a problem",
  completed: "Completed",
  no_match: "No caregiver found",
  cancelled: "Cancelled",
}

/** What happens next, for the family. */
export const STAGE_NEXT: Record<Stage, string> = {
  received: "We have your request. Our team will read it and contact you about the next steps. You have not been charged.",
  under_review:
    "Our team is checking which caregivers are free and suitable, and phoning them to confirm. You then get 1 to 3 caregiver profiles to choose from.",
  info_needed: "Our team needs a little more information before we can match a caregiver. Answer the question below.",
  choose:
    "These caregivers are approved for this care, work near you and are free for your times. Choose the one you would like, and they confirm in the app. Their surname and phone number are shared once the booking is paid.",
  awaiting_payment: "You chose your caregiver. Pay to confirm the booking.",
  confirmed: "Your booking is paid and confirmed.",
  in_progress: "Care is under way.",
  care_finished: "The care has finished. Tell us within the review window if anything went wrong.",
  issue: "You raised a problem with this booking. Our team is looking into it.",
  completed: "This booking is complete. Thank you for choosing Loving Keepers.",
  no_match: "We could not find a suitable caregiver for this request.",
  cancelled: "This request was cancelled.",
}

/** Stages a family moves through, in order, for the progress list. */
export const STAGE_STEPS: { stage: Stage; label: string }[] = [
  { stage: "received", label: "Received" },
  { stage: "under_review", label: "Under review" },
  { stage: "choose", label: "Choose your caregiver" },
  { stage: "awaiting_payment", label: "Awaiting payment" },
  { stage: "confirmed", label: "Confirmed" },
  { stage: "completed", label: "Completed" },
]

const BOOKING_STAGE: Record<BookingStatus, Stage> = {
  awaiting_payment: "awaiting_payment",
  confirmed: "confirmed",
  in_progress: "in_progress",
  review_window: "care_finished",
  issue_raised: "issue",
  completed: "completed",
  cancelled: "cancelled",
}

export function requestStage(r: {
  status: RequestStatus
  reviewStartedAt: string | null
  openQuestion: boolean
  bookingStatus?: BookingStatus | null
}): Stage {
  if (r.status === "cancelled") return "cancelled"
  if (r.status === "no_match") return "no_match"
  if (r.status === "booked") return r.bookingStatus ? BOOKING_STAGE[r.bookingStatus] : "awaiting_payment"
  if (r.openQuestion) return "info_needed"
  if (r.status === "shortlisted") return "choose"
  return r.reviewStartedAt ? "under_review" : "received"
}

/** Where a stage sits in STAGE_STEPS: -1 for stages off the main path (no match, cancelled). */
export function stageStep(stage: Stage): number {
  const at: Partial<Record<Stage, Stage>> = { info_needed: "under_review", in_progress: "confirmed", care_finished: "confirmed", issue: "confirmed" }
  return STAGE_STEPS.findIndex((s) => s.stage === (at[stage] ?? stage))
}
