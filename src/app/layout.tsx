import type { Metadata } from "next";
import { Nunito, Nunito_Sans } from "next/font/google";
import "./globals.css";

// next/font downloads these at build time and serves them from our own domain.
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["800"],
  display: "swap",
  preload: true,
});

const nunitoSans = Nunito_Sans({
  variable: "--font-nunito-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Loving Keepers: trusted caregivers for your family",
  description:
    "Book vetted, independent caregivers in Lagos by the hour, shift, week or month. A coordinator confirms every match.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-NG" className={`${nunito.variable} ${nunitoSans.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
