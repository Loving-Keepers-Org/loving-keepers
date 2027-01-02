// Structured data for search engines (schema.org JSON-LD). Facts only: no ratings or review counts.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

export const ORGANIZATION_REF = { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "Loving Keepers", url: SITE_URL }

/**
 * Who we are, on every public page: the organisation (one @id that other pages point to) and the
 * website. Only confirmed facts from src/content/company.ts; social profiles appear once filled in.
 */
export function siteData(company: { email: string | null; phone: string | null; social: Record<string, string | null> }) {
  const sameAs = Object.values(company.social).filter((v): v is string => !!v)
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Loving Keepers",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/mark-1024.png`, width: 1024, height: 1024 },
      slogan: "Care you can trust. People who truly care.",
      description: "Loving Keepers sources, screens and matches caregivers for families in Nigeria: elderly care, personal care, childcare, mother and baby support, special-needs support, daily living help and hospital companionship. Non-clinical home care.",
      areaServed: { "@type": "Country", name: "Nigeria" },
      knowsAbout: ["Home care", "Elderly care", "Childcare", "Postpartum support", "Special-needs support", "Hospital companionship", "Caregiver screening"],
      ...(company.email || company.phone
        ? { contactPoint: { "@type": "ContactPoint", contactType: "customer support", areaServed: "NG", availableLanguage: ["English"], ...(company.email && { email: company.email }), ...(company.phone && { telephone: company.phone }) } }
        : {}),
      ...(company.email ? { email: company.email } : {}),
      ...(company.phone ? { telephone: company.phone } : {}),
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Loving Keepers",
      url: SITE_URL,
      inLanguage: "en-NG",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ]
}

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
