// Country calling codes for the phone field. The countries families most often call from come
// first; the rest are alphabetical. `trunk` marks countries where people write a leading 0 at
// home (0803 …) that is dropped after the country code.

export type DialCountry = { iso: string; name: string; dial: string; trunk?: boolean; example?: string }

export const COMMON_DIAL: DialCountry[] = [
  { iso: "NG", name: "Nigeria", dial: "234", trunk: true, example: "803 123 4567" },
  { iso: "GB", name: "United Kingdom", dial: "44", trunk: true, example: "7700 900123" },
  { iso: "US", name: "United States", dial: "1", example: "201 555 0123" },
  { iso: "CA", name: "Canada", dial: "1", example: "506 234 5678" },
  { iso: "IE", name: "Ireland", dial: "353", trunk: true, example: "85 012 3456" },
]

export const OTHER_DIAL: DialCountry[] = [
  { iso: "AU", name: "Australia", dial: "61", trunk: true },
  { iso: "AT", name: "Austria", dial: "43", trunk: true },
  { iso: "BH", name: "Bahrain", dial: "973" },
  { iso: "BE", name: "Belgium", dial: "32", trunk: true },
  { iso: "BJ", name: "Benin", dial: "229" },
  { iso: "BW", name: "Botswana", dial: "267" },
  { iso: "BR", name: "Brazil", dial: "55", trunk: true },
  { iso: "BF", name: "Burkina Faso", dial: "226" },
  { iso: "CM", name: "Cameroon", dial: "237" },
  { iso: "CN", name: "China", dial: "86", trunk: true },
  { iso: "CI", name: "Côte d'Ivoire", dial: "225" },
  { iso: "CY", name: "Cyprus", dial: "357" },
  { iso: "CZ", name: "Czechia", dial: "420" },
  { iso: "DK", name: "Denmark", dial: "45" },
  { iso: "EG", name: "Egypt", dial: "20", trunk: true },
  { iso: "ET", name: "Ethiopia", dial: "251", trunk: true },
  { iso: "FI", name: "Finland", dial: "358", trunk: true },
  { iso: "FR", name: "France", dial: "33", trunk: true },
  { iso: "GM", name: "Gambia", dial: "220" },
  { iso: "DE", name: "Germany", dial: "49", trunk: true },
  { iso: "GH", name: "Ghana", dial: "233", trunk: true },
  { iso: "GR", name: "Greece", dial: "30" },
  { iso: "HK", name: "Hong Kong", dial: "852" },
  { iso: "HU", name: "Hungary", dial: "36" },
  { iso: "IN", name: "India", dial: "91", trunk: true },
  { iso: "IL", name: "Israel", dial: "972", trunk: true },
  { iso: "IT", name: "Italy", dial: "39" },
  { iso: "JM", name: "Jamaica", dial: "1" },
  { iso: "JP", name: "Japan", dial: "81", trunk: true },
  { iso: "KE", name: "Kenya", dial: "254", trunk: true },
  { iso: "KW", name: "Kuwait", dial: "965" },
  { iso: "LR", name: "Liberia", dial: "231", trunk: true },
  { iso: "LU", name: "Luxembourg", dial: "352" },
  { iso: "MY", name: "Malaysia", dial: "60", trunk: true },
  { iso: "ML", name: "Mali", dial: "223" },
  { iso: "MT", name: "Malta", dial: "356" },
  { iso: "MX", name: "Mexico", dial: "52" },
  { iso: "MA", name: "Morocco", dial: "212", trunk: true },
  { iso: "NL", name: "Netherlands", dial: "31", trunk: true },
  { iso: "NZ", name: "New Zealand", dial: "64", trunk: true },
  { iso: "NE", name: "Niger", dial: "227" },
  { iso: "NO", name: "Norway", dial: "47" },
  { iso: "OM", name: "Oman", dial: "968" },
  { iso: "PK", name: "Pakistan", dial: "92", trunk: true },
  { iso: "PH", name: "Philippines", dial: "63", trunk: true },
  { iso: "PL", name: "Poland", dial: "48" },
  { iso: "PT", name: "Portugal", dial: "351" },
  { iso: "QA", name: "Qatar", dial: "974" },
  { iso: "RO", name: "Romania", dial: "40", trunk: true },
  { iso: "RW", name: "Rwanda", dial: "250" },
  { iso: "SA", name: "Saudi Arabia", dial: "966", trunk: true },
  { iso: "SN", name: "Senegal", dial: "221" },
  { iso: "SL", name: "Sierra Leone", dial: "232", trunk: true },
  { iso: "SG", name: "Singapore", dial: "65" },
  { iso: "ZA", name: "South Africa", dial: "27", trunk: true },
  { iso: "KR", name: "South Korea", dial: "82", trunk: true },
  { iso: "ES", name: "Spain", dial: "34" },
  { iso: "SE", name: "Sweden", dial: "46", trunk: true },
  { iso: "CH", name: "Switzerland", dial: "41", trunk: true },
  { iso: "TZ", name: "Tanzania", dial: "255", trunk: true },
  { iso: "TG", name: "Togo", dial: "228" },
  { iso: "TT", name: "Trinidad and Tobago", dial: "1" },
  { iso: "TR", name: "Türkiye", dial: "90", trunk: true },
  { iso: "UG", name: "Uganda", dial: "256", trunk: true },
  { iso: "UA", name: "Ukraine", dial: "380", trunk: true },
  { iso: "AE", name: "United Arab Emirates", dial: "971", trunk: true },
  { iso: "ZM", name: "Zambia", dial: "260", trunk: true },
  { iso: "ZW", name: "Zimbabwe", dial: "263", trunk: true },
]

export const ALL_DIAL = [...COMMON_DIAL, ...OTHER_DIAL]

/** 🇳🇬 from "NG". */
export function flag(iso: string) {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

/** The whole number from a country and what was typed after it: "+234" + "0803 123 4567" → "+2348031234567". */
export function joinPhone(country: DialCountry, national: string) {
  let digits = national.replace(/\D/g, "")
  if (!digits) return ""
  if (country.trunk && digits.startsWith("0")) digits = digits.slice(1)
  return `+${country.dial}${digits}`
}

/**
 * Splits a saved number back into a country and the rest. Numbers saved without a + are treated
 * as Nigerian, as the rest of the site does. `prefer` picks between countries sharing a code (+1).
 */
export function splitPhone(value: string, prefer = "NG"): { country: DialCountry; national: string } {
  const fallback = ALL_DIAL.find((c) => c.iso === prefer) ?? COMMON_DIAL[0]
  const v = value.trim()
  if (!v.startsWith("+")) return { country: fallback, national: v }
  const digits = v.replace(/\D/g, "")
  const matches = ALL_DIAL.filter((c) => digits.startsWith(c.dial)).sort((a, b) => b.dial.length - a.dial.length)
  if (!matches.length) return { country: fallback, national: v }
  const best = matches.filter((c) => c.dial === matches[0].dial)
  const country = best.find((c) => c.iso === prefer) ?? best[0]
  return { country, national: digits.slice(country.dial.length) }
}

/** "+2348031234567" → "+234 8031234567", for showing a saved number back. */
export function formatPhone(value: string) {
  if (!value.startsWith("+")) return value
  const { country, national } = splitPhone(value)
  return national ? `+${country.dial} ${national}` : value
}
