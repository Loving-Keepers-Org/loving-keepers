// A request is urgent when care is due to start soon after it was sent. The handover document asks
// for urgent dates to stand out for the team, without promising families any availability.

export const URGENT_HOURS = 72

/** True when care starts within URGENT_HOURS of `from` (when the request was sent, or now). */
export function isUrgent(startAt: string | Date, from: string | Date = new Date()): boolean {
  const hours = (new Date(startAt).getTime() - new Date(from).getTime()) / 3_600_000
  return Number.isFinite(hours) && hours >= 0 && hours <= URGENT_HOURS
}
