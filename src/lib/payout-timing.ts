// When caregivers are paid, in words. A booking's pay becomes due payout_delay_hours after its last
// visit is checked out; the daily job (07:00 Lagos) picks it up, so it can take up to a day more.
// Weekly and monthly bookings are paid the same way, after their last visit.

/** "24–48 hours" for a 24-hour delay. */
export function payoutWindow(delayHours: number) {
  return `${delayHours}–${delayHours + 24} hours`
}

/** The full sentence for the site and FAQ. */
export function payoutSentence(delayHours: number) {
  const w = payoutWindow(delayHours)
  return `To your own bank account through Paystack, ${w} after you check out, as long as the family hasn't reported a problem. Weekly and monthly bookings work the same way: ${w} after your last visit of the week or month.`
}
