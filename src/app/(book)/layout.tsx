import Script from "next/script"
import { analyticsDomain } from "@/lib/site/analytics"

// The booking flow sits on its own: no site header or footer, so nothing pulls people away from
// finishing. The flow draws its own slim bar with the logo, progress and a way out.
export default function BookLayout({ children }: { children: React.ReactNode }) {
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
      <div className="min-h-svh bg-background">{children}</div>
    </>
  )
}
