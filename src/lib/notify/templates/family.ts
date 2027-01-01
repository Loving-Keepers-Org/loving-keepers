// Messages to families and care circle members. Text messages carry no notes or health details.
import { SITE, at, email, naira, signOff, when, type Payload, type Rendered } from "./format"

const booking = (p: Payload) => `${SITE}/account/bookings/${p.s("booking_id")}`

export const familyTemplates = {
  // Our team needs more information. The email carries the question; the text does not.
  request_info_needed: (p: Payload): Rendered => ({
    subject: `A question about your care request for ${p.s("recipient", "your relative")}`,
    text: email(
      p.hello,
      `Before we can match a caregiver for ${p.s("recipient", "your relative")}, our team needs a little more information:`,
      p.s("question"),
      `Answer here: ${SITE}/account/requests/${p.s("request_id")}`,
      signOff,
    ),
    sms: `Loving Keepers: we need a little more information about your care request. ${SITE}/account/requests/${p.s("request_id")}`,
  }),

  shortlist_ready: (p: Payload): Rendered => {
    const n = p.n("profiles")
    return {
      subject: `Choose a caregiver for ${p.s("recipient", "your relative")}`,
      text: email(
        p.hello,
        `${n === 1 ? "A checked caregiver is" : `${n} checked caregivers are`} free for ${p.care} from ${when(p.s("start_at"))}. Read ${n === 1 ? "their profile" : "their profiles"} and choose who you would like.`,
        `${SITE}/account/requests/${p.s("request_id")}`,
        "Nothing is charged until you choose and pay.",
        signOff,
      ),
      sms: `Loving Keepers: ${n === 1 ? "a caregiver is" : `${n} caregivers are`} ready for ${p.s("recipient", "your relative")}. Choose here: ${SITE}/account/requests/${p.s("request_id")}`,
    }
  },

  no_match: (p: Payload): Rendered => ({
    subject: `We could not find a caregiver for ${p.s("recipient", "your relative")}`,
    text: email(
      p.hello,
      `We are sorry: we could not find a suitable caregiver for ${p.care} from ${when(p.s("start_at"))}.`,
      p.s("reason") || null,
      "Nothing was charged. You can send a new request with different times.",
      `${SITE}/account`,
      signOff,
    ),
    sms: `Loving Keepers: sorry, we could not find a caregiver for ${when(p.s("start_at"))}. Nothing was charged. ${SITE}/account`,
  }),

  booking_confirmed_family: (p: Payload): Rendered => ({
    subject: `Booking confirmed: ${p.care}, ${when(p.s("start_at"))}`,
    text: email(
      p.hello,
      `Your payment is received and the booking is confirmed.`,
      [
        `Care: ${p.care}`,
        `Caregiver: ${p.s("caregiver_name")}`,
        `From: ${when(p.s("start_at"))}`,
        `To: ${when(p.s("end_at"))}`,
        `Paid: ${naira(p.n("paid_kobo"))}`,
        p.s("reference") ? `Reference: ${p.s("reference")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      `Your receipt, the caregiver's phone number and each visit's check-in and check-out are here:\n${booking(p)}`,
      signOff,
    ),
    sms: `Loving Keepers: booking confirmed. ${p.s("caregiver_first")} for ${p.s("recipient", "your relative")}, ${when(p.s("start_at"))}. Paid ${naira(p.n("paid_kobo"))}. ${booking(p)}`,
  }),

  checked_in: (p: Payload): Rendered => ({
    subject: `${p.s("caregiver_first")} has arrived`,
    text: email(p.hello, `${p.s("caregiver_first")} checked in for ${p.care} at ${at(p.s("at"))}.`, booking(p), signOff),
    sms: `Loving Keepers: ${p.s("caregiver_first")} checked in for ${p.s("recipient", "your relative")} at ${at(p.s("at"))}.`,
  }),

  // A caregiver filed an incident report. The details are on the booking page, never in the message.
  incident_reported: (p: Payload): Rendered => ({
    subject: `Incident report: ${p.care}`,
    text: email(
      p.hello,
      `${p.s("caregiver_first")} filled in an incident report during ${p.care}.`,
      p.b("serious") ? "They marked it as serious. Our team will call you today." : "Our team has been told and will follow up with you.",
      `Read the report on the booking page: ${booking(p)}`,
      signOff,
    ),
    sms: `Loving Keepers: ${p.s("caregiver_first")} reported an incident during ${p.s("recipient", "your relative")}'s care. Our team will follow up. ${booking(p)}`,
  }),

  checked_out: (p: Payload): Rendered => {
    const last = p.b("last")
    return {
      subject: last ? `Care finished: tell us how it went` : `${p.s("caregiver_first")} has left`,
      text: email(
        p.hello,
        `${p.s("caregiver_first")} checked out from ${p.care} at ${at(p.s("at"))}.`,
        p.s("note") ? `Their visit summary: ${p.s("note")}` : null,
        `The full visit log (what they did, how ${p.s("recipient", "your relative")} ate, drank and seemed) is on the booking page.`,
        last
          ? `That was the last visit. If anything was wrong, tell us by ${when(p.s("review_until"))}; otherwise the booking completes and the caregiver is paid.\n${booking(p)}`
          : booking(p),
        signOff,
      ),
      sms: last
        ? `Loving Keepers: care has finished. Anything wrong? Tell us by ${when(p.s("review_until"))}: ${booking(p)}`
        : `Loving Keepers: ${p.s("caregiver_first")} checked out at ${at(p.s("at"))}.`,
    }
  },

  booking_cancelled_family: (p: Payload): Rendered => {
    const refund = p.n("refund_kobo")
    return {
      subject: `Booking cancelled: ${p.care}, ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        `The booking for ${p.care} on ${when(p.s("start_at"))} is cancelled.`,
        p.s("reason") ? `Reason: ${p.s("reason")}` : null,
        refund > 0 ? `${naira(refund)} is being refunded to the card or account you paid with. Card refunds usually arrive within 5 to 10 working days.` : null,
        booking(p),
        signOff,
      ),
      sms: `Loving Keepers: the booking on ${when(p.s("start_at"))} is cancelled.${refund > 0 ? ` ${naira(refund)} is being refunded.` : ""} ${booking(p)}`,
    }
  },

  refund_sent: (p: Payload): Rendered => ({
    subject: `Refund of ${naira(p.n("amount_kobo"))} sent`,
    text: email(
      p.hello,
      `Paystack has sent back ${naira(p.n("amount_kobo"))} for ${p.care}${p.s("reference") ? ` (reference ${p.s("reference")})` : ""}. Your bank may take a few days to show it.`,
      booking(p),
      signOff,
    ),
    sms: `Loving Keepers: refund of ${naira(p.n("amount_kobo"))} sent. Your bank may take a few days to show it.`,
  }),

  // To someone a family added to a care circle. They may not have an account yet: they join by
  // signing up with this email address, and accept or decline on their family page.
  care_circle_invite: (p: Payload): Rendered => {
    const inviter = p.s("inviter", "A family member")
    const who = p.s("recipient", "their relative")
    const hasAccount = p.b("has_account")
    return {
      subject: `${inviter} added you to ${who}'s care circle`,
      text: email(
        p.hello,
        `${inviter} has added you to the Family Care Circle for ${who} on Loving Keepers, a home care service in Nigeria.`,
        [
          "As part of the care circle you can:",
          "- get a message when the caregiver arrives and leaves each visit",
          "- see each visit's check-in and check-out times",
          p.b("can_manage") ? "- request and cancel care for them" : "",
        ]
          .filter(Boolean)
          .join("\n"),
        hasAccount
          ? "Log in to join the care circle or decline."
          : `To join, create a free account using this email address (${p.s("invite_email")}). You will see the invitation and can join or decline.`,
        hasAccount ? `${SITE}/account` : `${SITE}/sign-up`,
        "You will not see their address or health details, and you will not be charged anything for joining.",
        `If you do not know ${inviter}, you can ignore this email.`,
        signOff,
      ),
      sms: `Loving Keepers: ${inviter} added you to ${who}'s care circle. We have emailed you how to join.`,
    }
  },

  request_received: (p: Payload): Rendered => ({
    subject: `We have your request: ${p.care}`,
    text: email(
      p.hello,
      `Thank you. We have your request for ${p.care} from ${when(p.s("start_at"))}.`,
      "Our team will phone suitable caregivers to check they are free, then send you 1 to 3 profiles to choose from. Nothing is charged until you choose and pay.",
      `${SITE}/account/requests/${p.s("request_id")}`,
      signOff,
    ),
    sms: `Loving Keepers: we have your request for ${when(p.s("start_at"))}. We will send you caregivers to choose from.`,
  }),

  review_request: (p: Payload): Rendered => ({
    subject: `How was the care from ${p.s("caregiver_first", "your caregiver")}?`,
    text: email(
      p.hello,
      `The booking for ${p.care} is complete. How did it go? A rating and a few words help other families and help ${p.s("caregiver_first", "the caregiver")} too. It takes a minute.`,
      booking(p),
      signOff,
    ),
    sms: `Loving Keepers: how was the care? Rate ${p.s("caregiver_first", "your caregiver")} here: ${booking(p)}`,
  }),

  // The caregiver the family chose declined or did not answer, so the next one on their list was offered the booking.
  caregiver_changed: (p: Payload): Rendered => ({
    subject: `Your booking has gone to ${p.s("caregiver_first", "the next caregiver")}`,
    text: email(
      p.hello,
      `Your first choice could not take ${p.care} from ${when(p.s("start_at"))}, so we have offered it to ${p.s("caregiver_first", "the next caregiver")}, the next caregiver on your list. Nothing changes in the price.`,
      p.b("paid")
        ? "If you would rather not go ahead, tell us and we will refund you in full."
        : "You will see on the booking page when they confirm.",
      booking(p),
      signOff,
    ),
    sms: `Loving Keepers: your booking for ${when(p.s("start_at"))} has gone to ${p.s("caregiver_first", "the next caregiver")} on your list. ${booking(p)}`,
  }),

  // Nobody on the family's list took the booking: the team is looking for someone.
  finding_caregiver: (p: Payload): Rendered => ({
    subject: `We are finding a caregiver for ${p.care}`,
    text: email(
      p.hello,
      `The caregivers on your list could not take ${p.care} from ${when(p.s("start_at"))}. Our team is now finding someone suitable and will contact you.`,
      p.b("paid")
        ? "If we cannot find anyone, you will get a full refund."
        : "You have not been charged.",
      booking(p),
      signOff,
    ),
    sms: `Loving Keepers: we are finding a caregiver for ${when(p.s("start_at"))}. Our team will contact you. ${booking(p)}`,
  }),

  caregiver_replaced_family: (p: Payload): Rendered => ({
    subject: `A new caregiver for ${p.care}`,
    text: email(
      p.hello,
      `We have arranged a different caregiver for ${p.care} from ${when(p.s("start_at"))}. Nothing changes in what you pay.`,
      "Their name and phone number will show on the booking page once they confirm.",
      booking(p),
      signOff,
    ),
    sms: `Loving Keepers: we have arranged a different caregiver for ${when(p.s("start_at"))}. Details: ${booking(p)}`,
  }),

  care_circle_joined: (p: Payload): Rendered => ({
    subject: `${p.s("member", "Someone")} joined ${p.s("recipient", "your relative")}'s care circle`,
    text: email(
      p.hello,
      `${p.s("member", "Someone you invited")} accepted your invitation and is now in the care circle for ${p.s("recipient", "your relative")}.`,
      `You can change what they can do, or remove them, at any time:\n${SITE}/account/people/${p.s("recipient_id")}`,
      signOff,
    ),
    sms: `Loving Keepers: ${p.s("member", "someone")} joined ${p.s("recipient", "your relative")}'s care circle.`,
  }),

  care_circle_left: (p: Payload): Rendered => ({
    subject: p.b("was_member")
      ? `${p.s("member", "Someone")} left ${p.s("recipient", "your relative")}'s care circle`
      : `${p.s("member", "Someone")} declined the care circle invitation`,
    text: email(
      p.hello,
      p.b("was_member")
        ? `${p.s("member", "Someone")} has left the care circle for ${p.s("recipient", "your relative")}. They no longer get updates.`
        : `${p.s("member", "Someone you invited")} declined your invitation to the care circle for ${p.s("recipient", "your relative")}.`,
      `${SITE}/account/people/${p.s("recipient_id")}`,
      signOff,
    ),
    sms: `Loving Keepers: ${p.s("member", "someone")} ${p.b("was_member") ? "left" : "declined"} ${p.s("recipient", "your relative")}'s care circle.`,
  }),
}
