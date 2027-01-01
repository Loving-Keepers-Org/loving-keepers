// The Loving Keepers email layout. Every email (queued messages and alerts) is written as plain text
// in src/lib/notify/templates; this turns that text into the branded HTML copy sent alongside it.
//
// Rules for the text it is given:
// - Paragraphs are separated by a blank line; single line breaks inside a paragraph are kept.
// - A line that is only a link becomes a button. Links inside a sentence become plain links.
//
// Built for email clients, not browsers: tables for layout, inline styles, a PNG logo (Gmail and
// Outlook do not show SVG), and system fonts, since most clients ignore web fonts.
import { COMPANY } from "@/content/company"
import { SITE } from "./templates/format"

// Pictures must load from the live site, also in emails sent from a development machine.
const ASSET_BASE = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(SITE) ? "https://www.lovingkeepers.com" : SITE

const C = {
  ink: "#294451",
  muted: "#4a6470",
  bg: "#f6f7f9",
  surface: "#ffffff",
  line: "#dde2e8",
  teal: "#2d7f83",
}
const FONT = "'Nunito Sans',Arial,Helvetica,sans-serif"

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")

const URL_ONLY = /^https?:\/\/\S+$/
const URL_INLINE = /https?:\/\/[^\s<]+[^\s<.,;:!?)]/g

// Words on a button, from where it leads. Unknown pages get a general label.
const BUTTON_LABELS: [RegExp, string][] = [
  [/\/account\/requests\/new/, "Request care"],
  [/\/account\/requests\//, "See the request"],
  [/\/account\/bookings\/[^/]+\/receipt/, "See the receipt"],
  [/\/account\/bookings\//, "See the booking"],
  [/\/account\/people\//, "See their details"],
  [/\/account\/?$/, "Open your dashboard"],
  [/\/caregiver\/offers/, "See the offer"],
  [/\/caregiver\/today/, "Open today's visits"],
  [/\/caregiver\/earnings/, "See your earnings"],
  [/\/caregiver\/agreement/, "Read the agreement"],
  [/\/caregiver\/payouts/, "Add your bank account"],
  [/\/caregiver\/application\/documents/, "Upload a document"],
  [/\/caregiver\/application/, "Open your application"],
  [/\/caregiver\/?$/, "Open your dashboard"],
  [/\/admin\/issues\//, "Open the issue"],
  [/\/admin\/bookings\//, "Open the booking"],
  [/\/admin\/requests\//, "Open the request"],
  [/\/admin\/caregivers\//, "Open the application"],
  [/\/admin\/money/, "Open the money page"],
  [/\/admin/, "Open the admin console"],
  [/\/sign-up/, "Create your account"],
  [/\/log-in/, "Log in"],
  [/\/dashboard/, "Open Loving Keepers"],
]

/** Words on a button: the message's own label for that link if it gives one, else from where it leads. */
export function buttonLabel(url: string, labels?: Record<string, string>): string {
  return labels?.[url] ?? BUTTON_LABELS.find(([re]) => re.test(url))?.[1] ?? "Open Loving Keepers"
}

function linkify(line: string): string {
  let out = ""
  let last = 0
  for (const m of line.matchAll(URL_INLINE)) {
    out += escape(line.slice(last, m.index))
    out += `<a href="${escape(m[0])}" style="color:${C.teal};text-decoration:underline;">${escape(m[0])}</a>`
    last = (m.index ?? 0) + m[0].length
  }
  return out + escape(line.slice(last))
}

function button(url: string, labels?: Record<string, string>): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr>
<td style="border-radius:8px;background:${C.teal};"><a href="${escape(url)}" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:8px;">${escape(buttonLabel(url, labels))}</a></td>
</tr></table>`
}

const p = (html: string) => `<p style="margin:0 0 16px;">${html}</p>`

/** One paragraph of text: runs of ordinary lines become a <p>; a line that is only a link becomes a button. */
function paragraph(block: string, labels?: Record<string, string>): string {
  const parts: string[] = []
  let lines: string[] = []
  const flush = () => {
    // "- item" lines read as a list: show a bullet instead of the dash.
    if (lines.length) parts.push(p(lines.map((l) => linkify(l.replace(/^- /, "\u2022 "))).join("<br>")))
    lines = []
  }
  for (const line of block.split("\n")) {
    if (URL_ONLY.test(line.trim())) {
      flush()
      parts.push(button(line.trim(), labels))
    } else lines.push(line)
  }
  flush()
  return parts.join("\n")
}

/** The first sentence-like line that is not a greeting, for the inbox preview. */
function preheader(text: string): string {
  const line = text
    .split(/\n+/)
    .map((l) => l.trim())
    .find((l) => l && !/^(hello|hi)\b/i.test(l) && !URL_ONLY.test(l))
  return (line ?? "").slice(0, 140)
}

function footer(): string {
  const contact = [
    COMPANY.email && `<a href="mailto:${escape(COMPANY.email)}" style="color:${C.muted};text-decoration:underline;">${escape(COMPANY.email)}</a>`,
    COMPANY.phone && `<a href="tel:${escape(COMPANY.phone)}" style="color:${C.muted};text-decoration:underline;">${escape(COMPANY.phone)}</a>`,
  ].filter(Boolean)
  // The legal line appears once there is more to it than the name.
  const legal =
    COMPANY.cacNumber || COMPANY.registeredAddress
      ? [COMPANY.legalName, COMPANY.cacNumber, COMPANY.registeredAddress].filter(Boolean).map((s) => escape(String(s)))
      : []
  return [
    contact.length ? `Questions? Write to ${contact.join(" or call ")}.` : "",
    `You are getting this email because of your Loving Keepers account or a request made for you. <a href="${ASSET_BASE}/privacy" style="color:${C.muted};text-decoration:underline;">How we use your information</a>.`,
    legal.join(" · "),
  ]
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 8px;">${line}</p>`)
    .join("\n")
}

/** The plain-text footer, so both copies of an email carry the same contact details. */
export function textFooter(): string {
  const contact = [COMPANY.email, COMPANY.phone].filter(Boolean).join(" or ")
  return [contact ? `Questions? Write to ${contact}.` : "", `${ASSET_BASE}/privacy`].filter(Boolean).join("\n")
}

/** The branded HTML for an email whose words are `text`. */
export function renderEmailHtml(subject: string, text: string, labels?: Record<string, string>): string {
  const body = text
    .trim()
    .split(/\n{2,}/)
    .map((block) => paragraph(block, labels))
    .join("\n")
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">${escape(preheader(text))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 20px;"><a href="${ASSET_BASE}" style="text-decoration:none;"><img src="${ASSET_BASE}/brand/logo-email.png" width="194" height="31" alt="Loving Keepers" style="display:block;border:0;outline:none;height:31px;width:194px;font-family:${FONT};font-size:20px;font-weight:700;color:${C.teal};"></a></td></tr>
<tr><td style="background:${C.surface};border:1px solid ${C.line};border-radius:12px;padding:32px 28px 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${C.ink};">
${body}
</td></tr>
<tr><td style="padding:20px 4px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${C.muted};">
${footer()}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}
