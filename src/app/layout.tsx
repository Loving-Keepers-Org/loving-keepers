import type { Metadata, Viewport } from "next";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com";

// Icons come from src/app (favicon.ico, icon.svg, apple-icon.png) and the social preview from
// src/app/opengraph-image.tsx; Next adds the tags for them.
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Loving Keepers: care you can trust, people who truly care",
  applicationName: "Loving Keepers",
  openGraph: {
    type: "website",
    siteName: "Loving Keepers",
    locale: "en_NG",
    title: "Loving Keepers: care you can trust, people who truly care",
    description: "Screened, trained and suitable caregivers for families in Nigeria.",
  },
  twitter: { card: "summary_large_image" },
  // Search Console and Bing Webmaster Tools ownership codes, set in the hosting environment.
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION && { google: process.env.GOOGLE_SITE_VERIFICATION }),
    ...(process.env.BING_SITE_VERIFICATION && { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } }),
  },
  description:
    "Loving Keepers sources, screens and matches caregivers in Nigeria for elderly care, childcare, mother and baby support, special needs, daily living help and hospital companionship.",
};

export const viewport: Viewport = { themeColor: "#FFFFFF" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-NG">
      <head>
        {/* Heading face is preloaded; body faces load on demand (font-display: swap). */}
        <link
          rel="preload"
          href="/fonts/nunito-latin-800-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
