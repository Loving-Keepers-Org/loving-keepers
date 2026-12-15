import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Loving Keepers: trusted caregivers for your family",
  description:
    "Book vetted, independent caregivers in Lagos by the hour, shift, week or month. A coordinator confirms every match.",
};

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
