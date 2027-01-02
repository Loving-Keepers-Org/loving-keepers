// Messages to caregivers. No family surname, address or health details before the booking is paid,
// and never in a text message.
import { DOC_NAME, SITE, email, naira, onDay, signOff, when, type Payload, type Rendered } from "./format"

export const caregiverTemplates = {
  // Joined the waitlist on /join (no account yet).
  waitlist_joined: (p: Payload): Rendered => ({
    subject: "You're on the Loving Keepers caregiver waitlist",
    text: email(
      p.hello,
      "Thank you for joining the Loving Keepers caregiver waitlist.",
      `We're opening in a few areas first. When we start taking applications${p.s("state") ? ` in ${p.s("state")}` : " near you"}, our team will contact you with the next steps: an online application, ID and reference checks, and a short interview.`,
      "Applying and the checks are free. We will never ask you to pay to join.",
      `While you wait, you can read how working with us works: ${SITE}/for-caregivers`,
      signOff,
    ),
    sms: "Loving Keepers: you're on our caregiver waitlist. We'll contact you when applications open near you. We never charge to join.",
  }),

  application_received: (p: Payload): Rendered => ({
    subject: "We have your application",
    text: email(
      p.hello,
      "Thank you for applying to Loving Keepers. Our team will review your application, check your ID, address and references, and contact you about an interview and a practical assessment.",
      `You can see where your application is at any time: ${SITE}/caregiver`,
      signOff,
    ),
    sms: `Loving Keepers: we have your application. Our team will contact you about the next steps. ${SITE}/caregiver`,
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
        held > 0 ? `${naira(held)} is still held while our team looks into an issue the family raised. You will hear when it is decided.` : null,
        `It is on its way to your bank account. See all your earnings: ${SITE}/caregiver/earnings`,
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
        `The family raised ${disputed > 0 ? "a dispute" : "a complaint"} about the booking on ${when(p.s("start_at"))}. Our team will call you to hear your side.`,
        disputed > 0 ? `${naira(disputed)} of your pay is held until it is decided. The rest is paid as normal.` : "Your pay is not affected unless our team decides otherwise.",
        signOff,
      ),
      sms: `Loving Keepers: the family raised an issue about ${when(p.s("start_at"))}. Our team will call you.`,
    }
  },

  caregiver_interview: (p: Payload): Rendered => ({
    subject: "Your checks are done: next, your interview",
    text: email(
      p.hello,
      "Good news: your ID, address and reference checks are done. The next step is an interview and a short practical assessment.",
      "Our team will phone you to arrange a time. Please keep your phone close.",
      `${SITE}/caregiver`,
      signOff,
    ),
    sms: "Loving Keepers: your checks are done. Our team will phone you to arrange your interview.",
  }),

  // Booked (or moved) in Admin › Caregivers. The place and notes stay out of the text message.
  interview_scheduled: (p: Payload): Rendered => {
    const moved = p.b("changed")
    const video = p.s("mode") === "video"
    return {
      subject: moved ? `Your interview has moved: ${when(p.s("start_at"))}` : `Your interview: ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        moved
          ? `We have changed your interview and short practical assessment. The new time is ${when(p.s("start_at"))}.`
          : `Your interview and short practical assessment are booked for ${when(p.s("start_at"))}. It takes about an hour.`,
        video
          ? `It is a video call. At the time, join here: ${p.s("place", "the link we send you")}\nUse a phone or laptop with a camera, somewhere quiet with good light. Keep your ID close: we will ask to see it at the start.`
          : `Where: ${p.s("place", "we will send you the address")}\nPlease arrive a few minutes early.`,
        p.s("details") ? `Please note: ${p.s("details")}` : "Please bring your original ID and your certificates, and wear comfortable clothes.",
        `If you can't make this time, contact us as soon as you can: ${SITE}/contact`,
        `You can also see the details on your dashboard: ${SITE}/caregiver`,
        signOff,
      ),
      sms: `Loving Keepers: your interview ${moved ? "has moved to" : "is booked for"} ${when(p.s("start_at"))}${video ? " (video call)" : ""}. Details in your email and at ${SITE}/caregiver`,
    }
  },

  interview_cancelled: (p: Payload): Rendered => ({
    subject: "Your interview is cancelled",
    text: email(
      p.hello,
      `Your interview on ${when(p.s("start_at"))} is cancelled. Our team will contact you to arrange a new time.`,
      `${SITE}/caregiver`,
      signOff,
    ),
    sms: `Loving Keepers: your interview on ${when(p.s("start_at"))} is cancelled. We'll contact you to arrange a new time.`,
  }),

  interview_reminder: (p: Payload): Rendered => {
    const video = p.s("mode") === "video"
    return {
      subject: `Reminder: your interview, ${when(p.s("start_at"))}`,
      text: email(
        p.hello,
        `A reminder that your interview and short practical assessment are at ${when(p.s("start_at"))}.`,
        video ? `Join the video call here: ${p.s("place", "the link in your booking email")}` : `Where: ${p.s("place", "the address in your booking email")}`,
        p.s("details") ? `Please note: ${p.s("details")}` : "Please bring your original ID and your certificates.",
        `If you can't make it, contact us now: ${SITE}/contact`,
        signOff,
      ),
      sms: `Loving Keepers: reminder, your interview is at ${when(p.s("start_at"))}${video ? " (video call)" : ""}. Details: ${SITE}/caregiver`,
    }
  },

  caregiver_rejected: (p: Payload): Rendered => ({
    subject: "Your Loving Keepers application",
    text: email(
      p.hello,
      "Thank you for applying to Loving Keepers. We are sorry: we cannot take your application forward this time.",
      "If you have questions, write to hello@lovingkeepers.com.",
      signOff,
    ),
    sms: "Loving Keepers: we cannot take your application forward this time. Thank you for applying.",
  }),

  caregiver_suspended: (p: Payload): Rendered => ({
    subject: "Your Loving Keepers account is on hold",
    text: email(
      p.hello,
      "Your account is on hold while our team reviews it. You will not receive new offers until then.",
      "Our team will contact you. If you have questions, write to hello@lovingkeepers.com.",
      signOff,
    ),
    sms: "Loving Keepers: your account is on hold while our team reviews it. We will contact you.",
  }),

  document_rejected: (p: Payload): Rendered => {
    const doc = DOC_NAME[p.s("doc_type")] ?? "document"
    return {
      subject: `Please upload your ${doc} again`,
      text: email(
        p.hello,
        `Our team could not accept the ${doc} you uploaded.`,
        p.s("note") ? `Why: ${p.s("note")}` : null,
        `Upload a new one here:\n${SITE}/caregiver/application/documents`,
        signOff,
      ),
      sms: `Loving Keepers: please upload your ${doc} again. The reason is in your email and here: ${SITE}/caregiver/application/documents`,
    }
  },

  document_expiring: (p: Payload): Rendered => {
    const doc = DOC_NAME[p.s("doc_type")] ?? "document"
    return {
      subject: `Your ${doc} expires on ${onDay(p.s("expires_on"))}`,
      text: email(
        p.hello,
        `The ${doc} you gave us expires on ${onDay(p.s("expires_on"))}. Please upload the new one before then, so you can keep receiving offers.`,
        `${SITE}/caregiver/application/documents`,
        signOff,
      ),
      sms: `Loving Keepers: your ${doc} expires on ${onDay(p.s("expires_on"))}. Upload the new one: ${SITE}/caregiver/application/documents`,
    }
  },

  service_decision: (p: Payload): Rendered => {
    const ok = p.b("approved")
    const service = p.s("service", "the service")
    return {
      subject: ok ? `You can now be offered ${service}` : `About ${service}`,
      text: email(
        p.hello,
        ok
          ? `Our team has approved you for ${service}. You can now receive offers for it.`
          : `Our team has not approved you for ${service} for now. Your other services are not affected. We can tell you why.`,
        `${SITE}/caregiver`,
        signOff,
      ),
      sms: ok ? `Loving Keepers: you are approved for ${service}.` : `Loving Keepers: you are not approved for ${service} for now.`,
    }
  },

  strike_recorded: (p: Payload): Rendered => ({
    subject: "A reliability strike was recorded",
    text: email(
      p.hello,
      `Our team recorded a reliability strike on your account${p.s("start_at") ? ` for the booking on ${when(p.s("start_at"))}` : ""}.`,
      p.s("reason") ? `Reason: ${p.s("reason")}` : null,
      "Too many strikes in a short time puts your account on hold. If you think this is wrong, write to hello@lovingkeepers.com.",
      signOff,
    ),
    sms: "Loving Keepers: a reliability strike was recorded on your account. Details are in your email.",
  }),

  booking_reassigned_caregiver: (p: Payload): Rendered => ({
    subject: `You are no longer on the booking for ${when(p.s("start_at"))}`,
    text: email(
      p.hello,
      `Our team has given the booking for ${p.s("service", "care")} on ${when(p.s("start_at"))} to another caregiver. You do not need to go.`,
      "If you have questions, write to hello@lovingkeepers.com.",
      `${SITE}/caregiver`,
      signOff,
    ),
    sms: `Loving Keepers: the booking on ${when(p.s("start_at"))} has gone to another caregiver. You do not need to go.`,
  }),

  application_reminder: (p: Payload): Rendered => ({
    subject: "Finish your Loving Keepers application",
    text: email(
      p.hello,
      "You started an application to work with Loving Keepers but have not sent it yet. Your answers are saved: it takes about 15 minutes to finish.",
      `${SITE}/caregiver/application`,
      signOff,
    ),
    sms: `Loving Keepers: your application is saved but not sent. Finish it here: ${SITE}/caregiver/application`,
  }),
}
