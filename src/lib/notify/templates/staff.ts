// Messages to coordinators and admins (email only).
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

  application_submitted_staff: (p: Payload): Rendered => ({
    subject: `New caregiver application: ${p.s("caregiver_name", "an applicant")}`,
    text: email(
      `${p.s("caregiver_name", "An applicant")} has sent their application. It is waiting in Applied.`,
      `${SITE}/admin/caregivers/${p.s("caregiver_id")}`,
    ),
    sms: `Loving Keepers: new caregiver application. ${SITE}/admin/caregivers/${p.s("caregiver_id")}`,
  }),

  request_new_staff: (p: Payload): Rendered => ({
    subject: `${isUrgent(p.s("start_at")) ? "Urgent: " : ""}New care request: ${p.s("service", "Care")}, ${when(p.s("start_at"))}`,
    text: email(
      `A family has asked for ${p.s("service", "care")}${p.s("area") ? ` in ${p.s("area")}` : ""}, starting ${when(p.s("start_at"))}. It is waiting to be matched.`,
      `${SITE}/admin/requests/${p.s("request_id")}`,
    ),
    sms: `Loving Keepers: new care request for ${when(p.s("start_at"))}. ${SITE}/admin/requests/${p.s("request_id")}`,
  }),

  // A visit log that needs a coordinator's eye: poor eating or drinking, unwell or upset, medicines not taken, a change, an incident.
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
