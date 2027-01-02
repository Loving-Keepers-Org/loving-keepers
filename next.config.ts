import type { NextConfig } from "next";
import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";

// Security headers on every response. Geolocation is allowed for this site only (check-in and the
// emergency button); camera and microphone are not used. Pages may not be framed by other sites.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.paystack.com" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  // Pin the project root: there are other lockfiles higher up on this machine.
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  // Preview images drawn on request (per service, area and post) read these fonts at run time.
  outputFileTracingIncludes: { "/**": ["./src/assets/fonts/*.woff"] },
  // Blog pictures live in the public blog-images bucket.
  images: { remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/blog-images/**" }] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // The customer area moved from /family to /account. Links in emails already sent keep working.
  async redirects() {
    return [
      { source: "/family", destination: "/account", permanent: true },
      { source: "/family/:path*", destination: "/account/:path*", permanent: true },
    ];
  },
};

// Readable stack traces in Sentry: source maps are uploaded at build time when the Sentry build
// variables are set in Vercel, and not served to visitors.
const sentryBuild = process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT;

export default sentryBuild
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
      widenClientFileUpload: true,
    })
  : nextConfig;
