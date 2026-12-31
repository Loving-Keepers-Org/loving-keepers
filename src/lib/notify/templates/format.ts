// Shared wording helpers for every template. Times are shown in Lagos time; money is whole kobo.
import { formatNaira } from "@/lib/money"

export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

const dayTime = new Intl.DateTimeFormat("en-NG", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
})
const timeOnly = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" })

/** "Tue 24 Dec, 9:00 am" in Lagos time. */
export const when = (iso: string) => dayTime.format(new Date(iso))
export const at = (iso: string) => timeOnly.format(new Date(iso))
const dateOnly = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })
/** "24 December 2026", for dates without a time (a document's expiry). */
export const onDay = (isoDate: string) => dateOnly.format(new Date(`${isoDate.slice(0, 10)}T12:00:00+01:00`))

/** What a caregiver's document type is called in messages. */
export const DOC_NAME: Record<string, string> = {
  id: "ID document",
  caregiver_certificate: "caregiver certificate",
  bls_certificate: "Basic Life Support certificate",
  certificate: "certificate",
  reference: "reference letter",
  police_certificate: "police character certificate",
  other: "document",
}
export const naira = (kobo: number) => formatNaira(kobo)

export type Rendered = { subject: string; text: string; sms: string }

/** Typed reads of a queued message's payload (it is JSON from the database). */
export class Payload {
  constructor(private readonly p: Record<string, unknown>) {}
  s(key: string, fallback = ""): string {
    const v = this.p[key]
    return typeof v === "string" ? v : v === null || v === undefined ? fallback : String(v)
  }
  n(key: string): number {
    const v = Number(this.p[key] ?? 0)
    return Number.isSafeInteger(v) ? v : 0
  }
  b(key: string): boolean {
    return this.p[key] === true || this.p[key] === "true"
  }
  /** "Hello Ngozi," or "Hello," */
  get hello(): string {
    const name = this.s("to_first")
    return name ? `Hello ${name},` : "Hello,"
  }
  /** "Companionship for Papa" */
  get care(): string {
    const who = this.s("recipient")
    return who ? `${this.s("service", "Care")} for ${who}` : this.s("service", "Care")
  }
}

export const signOff = "Loving Keepers"
export const email = (...paragraphs: (string | false | null | undefined)[]) => paragraphs.filter(Boolean).join("\n\n")
