// Messages that go to both sides, worded for each.
import { PLACEMENT_FEE_KIND_LABEL, isPlacementFeeKind, type PlacementFeeKind } from "@/lib/placement-fee"
import { SITE, email, naira, onDay, signOff, when, type Payload, type Rendered } from "./format"

function reminder(p: Payload, lead: string): Rendered {
  const cg = p.s("side") === "caregiver"
  const link = cg ? `${SITE}/caregiver/today` : `${SITE}/family/bookings/${p.s("booking_id")}`
  return {
    subject: `${lead}: ${p.s("service", "Care")}, ${when(p.s("slot_start"))}`,
    text: email(
      p.hello,
      cg
        ? `A reminder: ${p.care}, ${when(p.s("slot_start"))}. The address and notes are on your Today page. Check in when you arrive.`
        : `A reminder: ${p.s("caregiver_first")} comes for ${p.care} at ${when(p.s("slot_start"))}.`,
      link,
      signOff,
    ),
    sms: cg
      ? `Loving Keepers: ${lead.toLowerCase()}, ${p.s("service", "care")} at ${when(p.s("slot_start"))}. Address: ${link}`
      : `Loving Keepers: ${p.s("caregiver_first")} comes for ${p.s("recipient", "your relative")} at ${when(p.s("slot_start"))}.`,
  }
}

export const sharedTemplates = {
  // Sent straight after the contact form or a custom placement enquiry. Neither confirms anything.
  contact_received: (p: Payload): Rendered => ({
    subject: "We have your message",
    text: email(
      p.hello,
      `Thank you for contacting Loving Keepers. We have your message about: ${p.s("reason", "your enquiry")}.`,
      "Our team will review it and reply to this email address.",
      signOff,
    ),
    sms: "Loving Keepers: we have your message and will reply by email.",
  }),
  care_waitlist_joined: (p: Payload): Rendered => ({
    subject: "We will let you know when we cover your area",
    text: email(
      p.hello,
      `Thank you for your interest in Loving Keepers. We don't arrange care in ${p.s("area", "your area")} yet.`,
      "We open new areas once we have enough checked caregivers living there. We will email you as soon as we can arrange care in your area.",
      signOff,
    ),
    sms: "Loving Keepers: we will tell you when we can arrange care in your area.",
  }),
  area_opened: (p: Payload): Rendered => ({
    subject: `Loving Keepers now arranges care in ${p.s("area", "your area")}`,
    text: email(
      p.hello,
      `You asked us to tell you when we could arrange care near you. We now work in ${p.s("area", "your area")}.`,
      `Send a care request and a coordinator will match you with checked caregivers nearby: ${SITE}/book`,
      "You are receiving this because you joined our waitlist. You will not get any more emails about it.",
      signOff,
    ),
    sms: `Loving Keepers now arranges care in ${p.s("area", "your area")}. ${SITE}/book`,
  }),
  // A coordinator priced care by hand. The family may not have an account yet, so the email says
  // which address to sign in with.
  quote_sent: (p: Payload): Rendered => ({
    subject: `Your care quote from Loving Keepers: ${p.s("title", p.s("service", "care"))}`,
    text: email(
      p.hello,
      `We have prepared a quote for ${p.s("title", p.s("service", "the care you asked about"))}. The care price is ${naira(p.n("price_kobo"))}, starting ${onDay(p.s("start_date"))}.`,
      `See the full quote and accept or decline it here: ${SITE}/family/quotes/${p.s("quote_id")}`,
      "Sign in, or create an account, with this email address to open it. Once you accept, a coordinator matches you with a checked caregiver and you pay when you choose one.",
      `This quote is open until the end of ${onDay(p.s("expires_on"))}.`,
      signOff,
    ),
    sms: `Loving Keepers: your care quote is ready. ${SITE}/family/quotes/${p.s("quote_id")}`,
  }),
  placement_enquiry_received: (p: Payload): Rendered => ({
    subject: "We have your custom placement enquiry",
    text: email(
      p.hello,
      "Thank you for your custom caregiver placement enquiry.",
      "This is an enquiry, and it does not confirm a placement. Our team will review your requirements and contact you about the next steps.",
      signOff,
    ),
    sms: "Loving Keepers: we have your placement enquiry. It does not confirm a placement; we will contact you about next steps.",
  }),

  custom_care_received: (p: Payload): Rendered => ({
    subject: "We have your care request",
    text: email(
      p.hello,
      "Thank you for telling us about the care you need.",
      "A coordinator will review it and contact you. If it needs a custom price, we will email you a quote to accept or decline. Nothing is booked or charged until you accept.",
      signOff,
    ),
    sms: "Loving Keepers: we have your care request. A coordinator will review it and contact you.",
  }),

  // The family chose a caregiver from the candidates shared: the placement fee, with a link to pay.
  placement_payment_requested: (p: Payload): Rendered => {
    const kind = isPlacementFeeKind(p.s("fee_kind")) ? PLACEMENT_FEE_KIND_LABEL[p.s("fee_kind") as PlacementFeeKind].toLowerCase() : "placement"
    const n = p.n("caregivers") || 1
    const link = `${SITE}/placement/pay/${p.s("token")}`
    return {
      subject: "Your caregiver placement: the placement fee",
      text: email(
        p.hello,
        `Thank you for choosing your caregiver${n > 1 ? "s" : ""}. To confirm the placement, please pay the placement fee of ${naira(p.n("fee_kobo"))} (${kind}${n > 1 ? `, ${n} caregivers` : ""}${p.b("urgent") ? ", urgent start" : ""}). The start date is ${onDay(p.s("start_date"))}.`,
        `If the caregiver leaves or is not suitable within ${p.n("guarantee_days") || 60} days of starting, we find a replacement at no extra charge. The fee is not refunded in cash once someone is placed. You employ the caregiver directly and pay their salary yourself.`,
        `Pay securely here: ${link}`,
        signOff,
      ),
      sms: `Loving Keepers: your placement fee is ready to pay. ${link}`,
    }
  },

  placement_paid: (p: Payload): Rendered => ({
    subject: "Placement fee received: thank you",
    text: email(
      p.hello,
      `We have received your placement fee of ${naira(p.n("fee_kobo"))} (reference ${p.s("reference")}). Your placement is confirmed${p.s("start_date") ? `, with the caregiver starting on ${onDay(p.s("start_date"))}` : ""}.`,
      p.s("guarantee_until")
        ? `If the caregiver leaves or is not suitable before ${onDay(p.s("guarantee_until"))}, tell us and we will find a replacement at no extra charge.`
        : null,
      "Your coordinator will be in touch to follow up after the start.",
      signOff,
    ),
    sms: `Loving Keepers: placement fee received, ref ${p.s("reference")}. Thank you.`,
  }),

  // A coordinator answered in the help chat. Guests have no account, so they go back to the chat on
  // the device they used.
  support_reply: (p: Payload): Rendered => ({
    subject: "A coordinator replied to your message",
    text: email(
      p.hello,
      "A Loving Keepers coordinator replied to your message:",
      p.s("preview"),
      p.b("guest")
        ? `To answer, open ${SITE}/?help=messages on the phone or computer you messaged us from.`
        : `To answer, open the help chat: ${SITE}/?help=messages`,
      signOff,
    ),
    sms: `Loving Keepers: a coordinator replied to your message. ${SITE}/?help=messages`,
  }),

  reminder_24h: (p: Payload) => reminder(p, "Tomorrow"),
  reminder_2h: (p: Payload) => reminder(p, "Soon"),

  issue_decided: (p: Payload): Rendered => {
    const cg = p.s("side") === "caregiver"
    return {
      subject: `Decision on the issue about ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        `A coordinator has decided the issue about ${p.care} on ${when(p.s("start_at"))}.`,
        `Decision: ${p.s("outcome")}`,
        cg ? `Your pay for this booking is now ${naira(p.n("net_kobo"))}. ${SITE}/caregiver/earnings` : `${SITE}/family/bookings/${p.s("booking_id")}`,
        signOff,
      ),
      sms: `Loving Keepers: the issue about ${when(p.s("start_at"))} is decided. Details: ${cg ? `${SITE}/caregiver/earnings` : `${SITE}/family/bookings/${p.s("booking_id")}`}`,
    }
  },

  welcome: (p: Payload): Rendered => {
    const cg = p.s("side") === "caregiver"
    return {
      subject: cg ? "Welcome to Loving Keepers: your application is next" : "Welcome to Loving Keepers",
      text: email(
        p.hello,
        cg
          ? "Welcome, and thank you for wanting to care with us. Your next step is the application: about you, your services and hours, and your documents and references. It takes about 15 minutes and saves as you go."
          : "Welcome. When you are ready, tell us who needs care and when. A coordinator finds caregivers who are free, checked and suited to them, and you choose who comes.",
        cg ? `${SITE}/caregiver/application` : `${SITE}/family/requests/new`,
        "If you have questions, write to hello@lovingkeepers.com.",
        signOff,
      ),
      sms: cg
        ? `Loving Keepers: welcome. Start your application here: ${SITE}/caregiver/application`
        : `Loving Keepers: welcome. Request care here: ${SITE}/family/requests/new`,
    }
  },
}
