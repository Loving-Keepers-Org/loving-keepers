import { isValidElement, type ReactNode } from "react"
import { SERVICE_DETAIL, SERVICE_SLUG } from "@/content/services"
import type { QAGroup } from "@/content/faq"
import type { PostCard } from "@/lib/blog/data"
import { fromLine } from "@/lib/public/from-price"
import type { PublicRates } from "@/lib/public/rates"
import { lgaPath, stateLabel, type OpenState } from "@/lib/seo/areas"

// llms.txt (https://llmstxt.org): a plain Markdown summary of the site for AI assistants and answer
// engines, built from the same content and rate card as the pages so it never drifts. The short
// version links out; the full version also carries what each service includes and the questions.

const PAGES: [string, string, string][] = [
  ["/services", "Services", "Elderly care and companionship, personal care, childcare, mother and baby support, special-needs support, daily living help, hospital accompaniment and custom caregiver placement."],
  ["/pricing", "Pricing", "Daily, weekly and monthly prices, hospital accompaniment and custom placement."],
  ["/how-it-works", "How it works", "Send a care request, choose from checked caregivers who are free at your times, pay, and care begins. Sensitive care is reviewed by the team first."],
  ["/build-your-care", "Build your care", "Describe any mix of services and hours; the team prices it."],
  ["/custom-placement", "Custom caregiver placement", "A dedicated caregiver for long-term, live-in, direct employment or relocation arrangements."],
  ["/safety", "Safety and trust", "Identity checks, training and certificate verification, references, role suitability and ongoing feedback."],
  ["/care-in", "Where we work", "The states and local government areas served now."],
  ["/faq", "Questions", "Prices and fees, cancelling, payments, safety checks, privacy, booking from abroad and working as a caregiver."],
  ["/about", "About us", "Who Loving Keepers is and how it works with families and caregivers."],
  ["/for-caregivers", "For caregivers", "How trained caregivers join the Loving Keepers network."],
  ["/contact", "Contact", "How to reach the team."],
  ["/blog", "Guides", "Articles for families arranging care at home in Nigeria."],
]

/** The visible text of a JSX answer, for answers that are more than a string. Components that render their own content are skipped. */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(textOf).join("")
  if (isValidElement<{ children?: ReactNode }>(node)) {
    if (typeof node.type === "function" && !("href" in ((node.props as object) ?? {}))) return ""
    const inner = textOf(node.props.children)
    return node.type === "li" ? `\n- ${inner}` : node.type === "p" ? `${inner}\n` : inner
  }
  return ""
}

const clean = (s: string) => s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()

export function buildLlmsTxt(o: { site: string; rates: PublicRates | null; states: OpenState[]; posts: PostCard[]; faq?: QAGroup[]; full?: boolean }): string {
  const url = (p: string) => `${o.site}${p}`
  const live = o.rates?.services ?? []
  const out: string[] = []
  out.push("# Loving Keepers")
  out.push("")
  out.push("> Loving Keepers sources, screens and matches caregivers for families in Nigeria: elderly care and companionship, personal care, childcare, mother and baby support, special-needs support, daily living help and hospital accompaniment. Families book and pay online; caregivers are checked before they work. These are non-clinical home-care services.")
  out.push("")
  out.push(`Website: ${o.site}. Prices are in Nigerian naira and come from the live rate card.${o.states.length ? ` Care is arranged now in ${o.states.map((s) => stateLabel(s.state)).join(" and ")}.` : ""}`)
  out.push("")

  out.push("## Services")
  out.push("")
  for (const s of live) {
    const slug = SERVICE_SLUG[s.code]
    const d = SERVICE_DETAIL[s.code]
    const price = fromLine(o.rates, s.code)
    const line = `- [${s.name}](${url(slug ? `/services/${slug}` : "/services")}): ${d?.summary ?? s.description}${price ? ` ${price}.` : ""}`
    out.push(line)
    if (o.full && d) {
      out.push(`  - Includes: ${d.includes.join("; ")}.`)
      if (d.notIncluded.length) out.push(`  - Not included: ${d.notIncluded.join("; ")}.`)
      if (d.note) out.push(`  - ${d.note}`)
    }
  }
  if (o.rates?.carePackages.length) {
    out.push("")
    out.push("Care packages (monthly plans that combine services):")
    for (const p of o.rates.carePackages) out.push(`- ${p.name}: ${p.description}`)
  }
  out.push("")

  out.push("## Key pages")
  out.push("")
  for (const [p, name, about] of PAGES) out.push(`- [${name}](${url(p)}): ${about}`)
  out.push("")

  if (o.states.length) {
    out.push("## Areas")
    out.push("")
    for (const st of o.states) {
      out.push(`- [Home care in ${stateLabel(st.state)}](${url(`/care-in/${st.slug}`)})${o.full ? "" : `: ${st.lgas.length} local government areas`}`)
      if (o.full) for (const l of st.lgas) out.push(`  - [${l.name}](${url(lgaPath(l))})`)
    }
    out.push("")
  }

  if (o.full && o.faq?.length) {
    out.push("## Questions and answers")
    out.push("")
    for (const g of o.faq) {
      out.push(`### ${g.title}`)
      out.push("")
      for (const qa of g.items) {
        const a = clean(textOf(qa.a as ReactNode))
        if (a.length < 20) continue
        out.push(`**${qa.q}**`)
        out.push(a)
        out.push("")
      }
    }
  }

  if (o.posts.length) {
    out.push(o.full ? "## Guides" : "## Optional")
    out.push("")
    for (const p of o.posts.slice(0, o.full ? 200 : 30)) out.push(`- [${p.title}](${url(`/blog/${p.slug}`)}): ${p.excerpt}`)
    out.push("")
  }
  if (!o.full) {
    out.push(`A longer version with what each service includes, every area and the full questions and answers: ${url("/llms-full.txt")}`)
    out.push("")
  }
  return out.join("\n")
}
