// Messages that go to both sides, worded for each.
import { SITE, email, naira, signOff, when, type Payload, type Rendered } from "./format"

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
}
