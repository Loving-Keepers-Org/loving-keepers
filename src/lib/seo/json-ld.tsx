// Structured data for search engines (schema.org JSON-LD). Facts only: no ratings or review counts.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

export const ORGANIZATION_REF = { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "Loving Keepers", url: SITE_URL }

export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
}

/** Home › Services › Elderly care, as schema.org wants it. */
export function breadcrumbData(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${SITE_URL}${it.path}` })),
  }
}

/** Questions with plain-text answers only (answers with links are shown on the page but left out here). */
export function faqData(items: { q: string; a: unknown }[]) {
  const plain = items.filter((i): i is { q: string; a: string } => typeof i.a === "string")
  if (!plain.length) return null
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: plain.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  }
}
