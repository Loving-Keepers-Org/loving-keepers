import Script from "next/script"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { SupportChat } from "@/components/support/support-chat"
import { COMPANY } from "@/content/company"
import { analyticsDomain } from "@/lib/site/analytics"
import { JsonLd, siteData } from "@/lib/seo/json-ld"

// The header's Services menu reads the live rate card: rebuild at most every 10 minutes, like the pages.
export const revalidate = 600

// Public pages: header, main content and footer. Visit counting runs on these pages only, never in
// the signed-in portals.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const analytics = analyticsDomain()
  return (
    <>
      {analytics && <Script defer data-domain={analytics} src="https://plausible.io/js/script.js" strategy="afterInteractive" />}
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-4 py-2 font-bold focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <JsonLd data={siteData(COMPANY)} />
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <SupportChat area="site" />
    </>
  )
}
