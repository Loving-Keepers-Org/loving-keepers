import { existsSync } from "node:fs"
import { defineConfig, devices } from "@playwright/test"

// Keys for the booking journey (service role, Paystack TEST key) come from .env.local; never committed.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

// End-to-end tests. By default they start the production build locally (pnpm build first);
// set E2E_BASE_URL to test a deployed site instead, e.g. https://www.lovingkeepers.com.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3123"

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    // Installed Google Chrome, so no separate browser download is needed.
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "phone-360", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 760 }, channel: "chrome" } },
    { name: "phone-390", use: { ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, browserName: "chromium", channel: "chrome" } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 }, channel: "chrome" } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm exec next start -p 3123", url: baseURL, reuseExistingServer: true, timeout: 60_000 },
})
