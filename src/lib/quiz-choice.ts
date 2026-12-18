// What the home page's "Find the right care" quiz suggested, kept in this browser when someone
// continues to booking, so /book (or the family request form) starts from it. Nothing personal.
export const QUIZ_STORAGE_KEY = "lk_quiz_choice"
export const QUIZ_CHOICE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export type QuizChoice = {
  serviceCode: string
  mode: "hourly" | "package"
  packageCode: string
  hours: number
  /** The area they picked, by name; "" if somewhere else. */
  areaName?: string
  /** Paying with a card from outside Nigeria, for the fee in the price shown. */
  abroad?: boolean
  savedAt: number
}

/** Reads the saved choice if it is recent and well formed; otherwise null. */
export function readQuizChoice(raw: string | null, now = Date.now()): QuizChoice | null {
  if (!raw) return null
  try {
    const c = JSON.parse(raw) as Partial<QuizChoice>
    if (typeof c.serviceCode !== "string" || !c.serviceCode) return null
    if (c.mode !== "hourly" && c.mode !== "package") return null
    if (typeof c.packageCode !== "string" || typeof c.hours !== "number" || typeof c.savedAt !== "number") return null
    if (now - c.savedAt > QUIZ_CHOICE_MAX_AGE_MS || c.savedAt > now + 60_000) return null
    return c as QuizChoice
  } catch {
    return null
  }
}
