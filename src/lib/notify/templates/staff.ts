// Messages to coordinators and admins (email only).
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
}
