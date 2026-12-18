// The /book draft lives in this browser until it is sent, so a visitor can create an account (or
// confirm their email) and come back to it. It holds what they typed, so it is removed once sent
// and expires after 14 days.
import type { BookingDraft } from "@/lib/validation/booking"

export const DRAFT_STORAGE_KEY = "lk_booking_draft"
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

type Stored = { draft: Partial<BookingDraft>; step: number; savedAt: number }

export function loadDraft(): Stored | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Stored
    if (typeof s.savedAt !== "number" || Date.now() - s.savedAt > MAX_AGE_MS || typeof s.draft !== "object") {
      localStorage.removeItem(DRAFT_STORAGE_KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

export function saveDraft(draft: Partial<BookingDraft>, step: number) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ draft, step, savedAt: Date.now() }))
  } catch {
    // Private browsing or storage full: the flow still works, it just won't survive a reload.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // nothing to do
  }
}
