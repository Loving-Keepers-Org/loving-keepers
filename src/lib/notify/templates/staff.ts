// Messages to admins (email only).
import { TOPIC_LABEL, type Topic } from "@/lib/support/shared"
import { isUrgent } from "@/lib/urgency"
import { visitLogFlags } from "@/lib/validation/visit-log"
import { SITE, email, naira, when, type Payload, type Rendered } from "./format"

export const staffTemplates = {
  issue_raised_staff: (p: Payload): Rendered => {
    const disputed = p.n("disputed_kobo")
    return {
      subject: `${disputed > 0 ? `Dispute (${naira(disputed)})` : "Complaint"}: ${p.care}, ${when(p.s("start_at"))}`,
      text: email(
        `The family (${p.s("family_first")}) raised ${disputed > 0 ? `a dispute over ${naira(disputed)}; that amount is held from ${p.s("caregiver_name")}'s payout` : "a complaint"}.`,
        `What they said: ${p.s("description")}`,
        `Record a decision on the booking: ${SITE}/admin/bookings/${p.s("booking_id")}`,
      ),
      sms: `Loving Keepers: issue raised on ${when(p.s("start_at"))}. ${SITE}/admin/bookings/${p.s("booking_id")}`,
    }
  },

  // An LGA opened to families by itself: enough approved caregivers now live there.
  area_opened_staff: (p: Payload): Rendered => ({
    subject: `${p.s("area", "An area")} is now open to families`,
    text: email(
      `${p.s("area", "An area")}, ${p.s("state", "")} now has ${p.n("caregivers")} approved caregivers living there, so it has opened to families by itself. Families who were waiting there have been emailed.`,
      `To pause it, open Areas: ${SITE}/admin/areas`,
    ),
    sms: `Loving Keepers: ${p.s("area", "an area")} is now open to families. ${SITE}/admin/areas`,
  }),

  // An open LGA dropped below the number of approved caregivers it should have. It stays open.
  area_thin_staff: (p: Payload): Rendered => ({
    subject: `${p.s("area", "An open area")} is short of caregivers`,
    text: email(
      `${p.s("area", "An open area")}, ${p.s("state", "")} now has ${p.n("caregivers")} approved ${p.n("caregivers") === 1 ? "caregiver" : "caregivers"} living there, fewer than the ${p.n("need")} it should have. It is still open, so families there may not get a match, or cover when a caregiver is away.`,
      `Recruit caregivers there, or pause it in Areas: ${SITE}/admin/areas`,
    ),
    sms: `Loving Keepers: ${p.s("area", "an open area")} is short of caregivers. ${SITE}/admin/areas`,
  }),

  application_submitted_staff: (p: Payload): Rendered => ({
    subject: `New caregiver application: ${p.s("caregiver_name", "an applicant")}`,
    text: email(
      `${p.s("caregiver_name", "An applicant")} has sent their application. It is waiting in Applied.`,
      `${SITE}/admin/caregivers/${p.s("caregiver_id")}`,
    ),
    sms: `Loving Keepers: new caregiver application. ${SITE}/admin/caregivers/${p.s("caregiver_id")}`,
  }),

  // Nobody on the list took a booking (or it needed review): find a caregiver, or cancel and refund.
  booking_needs_caregiver: (p: Payload): Rendered => ({
    subject: `${isUrgent(p.s("start_at")) ? "Urgent: " : ""}Booking needs a caregiver: ${p.s("service", "Care")}, ${when(p.s("start_at"))}`,
    text: email(
      `Nobody on the family's list has taken ${p.s("service", "care")} for ${p.s("recipient", "the family")}, starting ${when(p.s("start_at"))}.${p.b("paid") ? " The family has paid." : " The family has not paid yet."}`,
      "Replace the caregiver from the booking page, or cancel it with a full refund if nobody can go. Nothing is cancelled automatically.",
      `${SITE}/admin/bookings/${p.s("booking_id")}`,
    ),
    sms: `Loving Keepers: a booking for ${when(p.s("start_at"))} needs a caregiver. ${SITE}/admin/bookings/${p.s("booking_id")}`,
  }),

  booking_needs_caregiver_urgent: (p: Payload): Rendered => ({
    subject: `Urgent: still no caregiver for ${when(p.s("start_at"))}`,
    text: email(
      `${p.s("service", "Care")} for ${p.s("recipient", "the family")} starts ${when(p.s("start_at"))} and still has no caregiver.`,
      "Replace the caregiver now, or cancel with a full refund and call the family.",
      `${SITE}/admin/bookings/${p.s("booking_id")}`,
    ),
    sms: `Loving Keepers: URGENT, still no caregiver for ${when(p.s("start_at"))}. ${SITE}/admin/bookings/${p.s("booking_id")}`,
  }),

  // A transfer from the Loving Keepers balance to a caregiver failed or was reversed.
  payout_failed_staff: (p: Payload): Rendered => ({
    subject: `Payout failed: ${naira(p.n("amount_kobo"))}`,
    text: email(
      `A transfer of ${naira(p.n("amount_kobo"))} to a caregiver did not go through. Paystack said: ${p.s("reason", "no reason given")}.`,
      "Check the caregiver's bank details and your Paystack balance, then send it again from Payouts.",
      `${SITE}/admin/payouts`,
    ),
    sms: `Loving Keepers: a caregiver payout of ${naira(p.n("amount_kobo"))} failed. ${SITE}/admin/payouts`,
  }),

  request_new_staff: (p: Payload): Rendered => ({
    subject: `${isUrgent(p.s("start_at")) ? "Urgent: " : ""}New care request: ${p.s("service", "Care")}, ${when(p.s("start_at"))}`,
    text: email(
      `A family has asked for ${p.s("service", "care")}${p.s("area") ? ` in ${p.s("area")}` : ""}, starting ${when(p.s("start_at"))}. It is waiting to be matched.`,
      `${SITE}/admin/requests/${p.s("request_id")}`,
    ),
    sms: `Loving Keepers: new care request for ${when(p.s("start_at"))}. ${SITE}/admin/requests/${p.s("request_id")}`,
  }),

  // A visit log that needs our team's eye: poor eating or drinking, unwell or upset, medicines not taken, a change, an incident.
  visit_log_flagged_staff: (p: Payload): Rendered => {
    const flags = visitLogFlags({
      ate: p.s("ate"),
      drank: p.s("drank"),
      mood: p.s("mood"),
      medicine: p.s("medicine"),
      changed: p.b("changed"),
      had_incident: p.b("had_incident"),
    })
    return {
      subject: `Visit log needs a look: ${p.care}`,
      text: email(
        `${p.s("caregiver_name")} checked out from ${p.care} and the visit log needs a look:`,
        flags.map((f) => `- ${f}`).join("\n"),
        p.s("change_details") ? `What was different: ${p.s("change_details")}` : null,
        `Their summary: ${p.s("summary")}`,
        `${SITE}/admin/bookings/${p.s("booking_id")}`,
      ),
      sms: `Loving Keepers: a visit log needs a look. ${SITE}/admin/bookings/${p.s("booking_id")}`,
    }
  },

  placement_paid_staff: (p: Payload): Rendered => ({
    subject: `Placement fee paid: ${p.s("family_name", "a family")}`,
    text: email(
      `${p.s("family_name", "A family")} paid the placement fee of ${naira(p.n("fee_kobo"))} online. The enquiry is now marked placed${p.s("start_date") ? `, starting ${p.s("start_date")}` : ""}.`,
      `${SITE}/admin/placements/${p.s("enquiry_id")}`,
    ),
    sms: `Loving Keepers: placement fee paid. ${SITE}/admin/placements/${p.s("enquiry_id")}`,
  }),

  request_info_reply_staff: (p: Payload): Rendered => ({
    subject: `Family answered: ${p.s("service", "care request")}`,
    text: email(
      `The family answered your question about their ${p.s("service", "care").toLowerCase()} request.`,
      `${SITE}/admin/requests/${p.s("request_id")}`,
    ),
    sms: `Loving Keepers: a family answered your question. ${SITE}/admin/requests/${p.s("request_id")}`,
  }),

  quote_declined_staff: (p: Payload): Rendered => ({
    subject: `Quote declined: ${p.s("title", "a custom quote")}`,
    text: email(
      `${p.s("name") || "The family"} declined the quote "${p.s("title")}".`,
      p.s("reason") ? `Their reason: ${p.s("reason")}` : "They did not give a reason.",
      `${SITE}/admin/quotes/${p.s("quote_id")}`,
    ),
    sms: `Loving Keepers: a quote was declined. ${SITE}/admin/quotes/${p.s("quote_id")}`,
  }),

  support_message_staff: (p: Payload): Rendered => ({
    subject: `Help chat: ${p.s("name", "A visitor")} (${TOPIC_LABEL[p.s("topic") as Topic] ?? "Other"})`,
    text: email(
      `${p.s("name", "A visitor")} sent a message in the help chat:`,
      p.s("preview"),
      `Reply in the inbox: ${SITE}/admin/inbox/${p.s("conversation_id")}`,
    ),
    sms: `Loving Keepers: new help chat message. ${SITE}/admin/inbox/${p.s("conversation_id")}`,
  }),

  payment_flag_staff: (p: Payload): Rendered => ({
    subject: `Payment flag: ${FLAG_NAME[p.s("kind")] ?? p.s("kind", "check needed")}`,
    text: email(
      `A payment needs checking: ${FLAG_NAME[p.s("kind")] ?? p.s("kind", "unknown problem")}${p.s("reference") ? ` (Paystack reference ${p.s("reference")})` : ""}.`,
      `${SITE}/admin/money`,
    ),
    sms: `Loving Keepers: a payment needs checking. ${SITE}/admin/money`,
  }),
}

const FLAG_NAME: Record<string, string> = {
  missing_payment: "payment missing from our records",
  amount_mismatch: "amount does not match",
  not_in_paystack: "payment not found in Paystack",
  card_country: "card country does not match the fee charged",
  extra_payment: "extra payment",
  refund_failed: "refund failed",
  replacement_after_split: "caregiver replaced after the payment was split",
}
