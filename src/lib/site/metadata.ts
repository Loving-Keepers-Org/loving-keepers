import type { Metadata } from "next"

export const SITE_NAME = "Loving Keepers"

/**
 * Title, description, canonical address and social preview text for a public page. Without this, a page
 * that sets only a title would share the home page's preview text, because Next replaces openGraph as a whole.
 * Each page's social image comes from its own opengraph-image.tsx.
 */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const full = `${title} | ${SITE_NAME}`
  return {
    title: full,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_NG", title: full, description, url: path },
    twitter: { card: "summary_large_image", title: full, description },
  }
}
