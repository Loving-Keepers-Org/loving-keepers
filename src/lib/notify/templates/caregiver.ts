// Messages to caregivers. No family surname, address or health details before the booking is paid,
// and never in a text message.
import { SITE, email, naira, signOff, when, type Payload, type Rendered } from "./format"

export const caregiverTemplates = {
  application_received: (p: Payload): Rendered => ({
    subject: "We have your application",
    text: email(
      p.hello,
      "Thank you for applying to Loving Keepers. A coordinator will review your application, check your ID, address and references, and contact you about an interview and a practical assessment.",
      `You can see where your application is at any time: ${SITE}/caregiver`,
      signOff,
    ),
    sms: `Loving Keepers: we have your application. A coordinator will contact you about the next steps. ${SITE}/caregiver`,
  }),

  caregiver_approved: (p: Payload): Rendered => ({
    subject: "You are approved to work with Loving Keepers",
    text: email(
      p.hello,
      "You are approved. Before you can receive offers, sign in to accept the provider agreement and add the bank account we pay you into.",
      `${SITE}/caregiver`,
      signOff,
    ),
    sms: `Loving Keepers: you are approved. Sign in to accept the agreement and add your bank account: ${SITE}/caregiver`,
  }),

  offer_new: (p: Payload): Rendered => {
    const area = p.s("area")
    return {
      subject: `New offer: ${p.s("service", "Care")}, ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        `A family has chosen you for ${p.s("service", "care")}${area ? ` in ${area}` : ""}, starting ${when(p.s("start_at"))}. Your pay: ${naira(p.n("caregiver_net_kobo"))}.`,
        `Read the duties, hours and cancellation terms, then accept or decline${p.s("expires_at") ? ` by ${when(p.s("expires_at"))}` : ""}:\n${SITE}/caregiver/offers`,
        signOff,
      ),
      sms: `Loving Keepers: new offer, ${p.s("service", "care")}${area ? ` in ${area}` : ""}, ${when(p.s("start_at"))}. Pay ${naira(p.n("caregiver_net_kobo"))}. Answer here: ${SITE}/caregiver/offers`,
    }
  },

  booking_confirmed_caregiver: (p: Payload): Rendered => ({
    subject: `Confirmed: ${p.care}, ${when(p.s("start_at"))}`,
    text: email(
      p.hello,
      `The family has paid, so your booking is confirmed: ${p.care}, from ${when(p.s("start_at"))} to ${when(p.s("end_at"))}. Your pay: ${naira(p.n("caregiver_net_kobo"))}.`,
      `The address, notes and emergency contact are on your Today page. Check in when you arrive and check out when you leave:\n${SITE}/caregiver/today`,
      signOff,
    ),
    sms: `Loving Keepers: confirmed. ${p.care}, ${when(p.s("start_at"))}. The address is on your Today page: ${SITE}/caregiver/today`,
  }),

  booking_cancelled: (p: Payload): Rendered => {
    const share = p.n("caregiver_share_kobo")
    const paidLine = !p.b("paid")
      ? "The family did not go ahead before paying, so the offer is withdrawn. Nothing changes for you."
      : share > 0
        ? `Under the cancellation terms you are paid ${naira(share)} for this booking.`
        : "There is no payment for this booking."
    return {
      subject: `Cancelled: ${p.s("service", "Care")}, ${when(p.s("start_at"))}`,
      text: email(p.hello, `The booking for ${p.s("service", "care")} on ${when(p.s("start_at"))} is cancelled.`, paidLine, `${SITE}/caregiver`, signOff),
      sms: `Loving Keepers: the booking on ${when(p.s("start_at"))} is cancelled. Do not go. ${SITE}/caregiver`,
    }
  },

  payout_released: (p: Payload): Rendered => {
    const held = p.n("held_kobo")
    return {
      subject: `${naira(p.n("amount_kobo"))} paid for ${p.s("service", "care")}`,
      text: email(
        p.hello,
        `${naira(p.n("amount_kobo"))} for ${p.s("service", "care")} on ${when(p.s("start_at"))} is yours.`,
        held > 0 ? `${naira(held)} is still held while a coordinator looks into an issue the family raised. You will hear when it is decided.` : null,
        `Paystack sends it to your bank on its settlement schedule. See all your earnings: ${SITE}/caregiver/earnings`,
        signOff,
      ),
      sms: `Loving Keepers: ${naira(p.n("amount_kobo"))} paid for ${when(p.s("start_at"))}.${held > 0 ? ` ${naira(held)} still held.` : ""} ${SITE}/caregiver/earnings`,
    }
  },

  issue_raised_caregiver: (p: Payload): Rendered => {
    const disputed = p.n("disputed_kobo")
    return {
      subject: `The family raised an issue about ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        `The family raised ${disputed > 0 ? "a dispute" : "a complaint"} about the booking on ${when(p.s("start_at"))}. A coordinator will call you to hear your side.`,
        disputed > 0 ? `${naira(disputed)} of your pay is held until it is decided. The rest is paid as normal.` : "Your pay is not affected unless the coordinator decides otherwise.",
        signOff,
      ),
      sms: `Loving Keepers: the family raised an issue about ${when(p.s("start_at"))}. A coordinator will call you.`,
    }
  },
}
