// Phone numbers are stored in E.164 (+2348031234567).
// Nigerian numbers may be typed locally (08031234567) or with the country code;
// diaspora numbers must start with + and their country code.

export function normalisePhone(raw: string): string | null {
  const trimmed = raw.trim()
  const hasPlus = trimmed.startsWith("+")
  const digits = trimmed.replace(/\D/g, "")
  if (!digits) return null

  let e164: string
  if (hasPlus) e164 = `+${digits}`
  else if (digits.startsWith("234")) e164 = `+${digits}`
  else if (digits.length === 11 && digits.startsWith("0")) e164 = `+234${digits.slice(1)}`
  else if (digits.length === 10 && /^[789]/.test(digits)) e164 = `+234${digits}`
  else return null

  if (e164.startsWith("+234")) {
    // Nigerian mobile: +234 then 10 digits starting 7, 8 or 9.
    return /^\+234[789]\d{9}$/.test(e164) ? e164 : null
  }
  // E.164 allows up to 15 digits; shortest real numbers are around 8.
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null
}

/** Shows only the last three digits, for "we sent a code to …". */
export function maskPhone(e164: string): string {
  return `${e164.slice(0, 4)} ••• ••• ${e164.slice(-3)}`
}
