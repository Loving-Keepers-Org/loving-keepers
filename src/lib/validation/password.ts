// Rules for choosing a password, shared by the forms (live checklist) and the server (Zod).
// Length matters most; a letter plus a number or symbol, and not one of the passwords people use
// most, keeps out the easy guesses. Logging in only checks that a password was typed.

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 72

// The most used passwords that would otherwise pass the rules (lowercase, compared without spaces).
const COMMON = new Set([
  "password1", "password12", "password123", "password1234", "passw0rd12", "qwerty1234", "qwertyuiop1", "1q2w3e4r5t", "1qaz2wsx3edc",
  "abcd123456", "abc1234567", "iloveyou12", "welcome123", "welcome1234", "letmein123", "admin12345", "football12", "princess12",
  "sunshine12", "computer12", "trustno123", "jesus12345", "godisgood1", "nigeria123", "nigeria1234", "lagos12345", "abuja12345",
  "lovingkeepers1", "lovingkeepers123", "loving1234", "keepers123", "caregiver1", "caregiver123", "password!1", "p@ssword12", "p@ssw0rd12",
])

export type PasswordRule = { id: string; label: string; test: (pw: string) => boolean }

export const PASSWORD_RULES: PasswordRule[] = [
  { id: "length", label: `At least ${PASSWORD_MIN} characters`, test: (pw) => pw.length >= PASSWORD_MIN },
  { id: "letter", label: "A letter", test: (pw) => /\p{L}/u.test(pw) },
  { id: "number", label: "A number or symbol", test: (pw) => /[\p{N}\p{P}\p{S}]/u.test(pw) },
  { id: "common", label: "Not a common password", test: (pw) => pw.length > 0 && !isCommon(pw) },
]

export function isCommon(pw: string) {
  const p = pw.toLowerCase().replace(/\s+/g, "")
  return COMMON.has(p) || /^(.)\1+$/.test(p) || /^(0123456789|1234567890|9876543210)+/.test(p)
}

/** 0 (nothing typed) to 4 (strong), for the meter. */
export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0
  if (!PASSWORD_RULES.every((r) => r.test(pw))) return 1
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[\p{P}\p{S}\s]/u].filter((re) => re.test(pw)).length
  if (pw.length >= 16 || (pw.length >= 12 && kinds >= 3)) return 4
  if (pw.length >= 12 || kinds >= 3) return 3
  return 2
}

export const STRENGTH_LABEL = ["", "Too weak", "Okay", "Good", "Strong"] as const
