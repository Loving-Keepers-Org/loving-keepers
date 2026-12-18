import type { Metadata, Viewport } from "next";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com";

// Icons come from src/app (favicon.ico, icon.svg, apple-icon.png) and the social preview from
// src/app/opengraph-image.tsx; Next adds the tags for them.
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Loving Keepers: trusted caregivers for your family",
  applicationName: "Loving Keepers",
  openGraph: {
    type: "website",
    siteName: "Loving Keepers",
    locale: "en_NG",
    title: "Loving Keepers: trusted caregivers for your family",
    description: "Book vetted, independent caregivers in Nigeria by the hour, shift, week or month.",
  },
  twitter: { card: "summary_large_image" },
  description:
    "Book vetted, independent caregivers in Nigeria by the hour, shift, week or month. A coordinator confirms every match.",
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
