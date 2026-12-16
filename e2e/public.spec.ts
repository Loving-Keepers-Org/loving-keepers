import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

// Every public page: loads, one main heading, no sideways scroll on phones, images sized, no console
// errors, and no WCAG 2.2 AA problems that axe can find.
const PAGES = ["/", "/services", "/how-it-works", "/safety", "/for-caregivers", "/faq", "/about", "/terms", "/privacy", "/cookies", "/log-in", "/sign-up", "/forgot-password"]

for (const path of PAGES) {
  test(`${path} works and is accessible`, async ({ page }) => {
    const errors: string[] = []
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text())
    })
    const res = await page.goto(path)
    expect(res?.status()).toBe(200)
    await expect(page).toHaveTitle(/Loving Keepers/)
    await expect(page.locator("h1")).toHaveCount(1)

    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(sideways, "page scrolls sideways").toBeLessThanOrEqual(0)

    const unsized = await page.locator("main img:not([width]), main img:not([height])").count()
    expect(unsized, "images without width and height").toBe(0)

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([])
    expect(errors.filter((e) => !/Download the React DevTools|favicon/.test(e))).toEqual([])
  })
}

test("social preview tags on a page", async ({ page }) => {
  await page.goto("/services")
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Services and prices | Loving Keepers")
  const image = await page.locator('meta[property="og:image"]').getAttribute("content")
  const res = await page.request.get(image!.replace(/^https?:\/\/[^/]+/, ""))
  expect(res.headers()["content-type"]).toContain("image/png")
})

test("unknown pages show the designed 404", async ({ page }) => {
  const res = await page.goto("/no-such-page")
  expect(res?.status()).toBe(404)
  await expect(page.getByRole("link", { name: /home/i }).first()).toBeVisible()
})

test("signed-out visitors are sent to log in", async ({ page }) => {
  await page.goto("/admin/settings")
  await expect(page).toHaveURL(/\/log-in\?next=%2Fadmin%2Fsettings/)
})

test("log-in checks fields beside them, and the bot trap is hidden", async ({ page }) => {
  await page.goto("/log-in")
  await page.getByRole("button", { name: "Log in" }).click()
  await expect(page.getByText("Enter your password")).toBeVisible()
  // Off screen for people, and out of the accessibility tree for screen readers.
  const box = await page.locator('input[name="trap"]').boundingBox()
  expect(box!.x + box!.width).toBeLessThan(0)
  await expect(page.getByRole("textbox", { name: "Leave this empty" })).toHaveCount(0)
})

test("security headers are sent", async ({ page }) => {
  const res = await page.goto("/")
  const h = res!.headers()
  expect(h["x-frame-options"]).toBe("DENY")
  expect(h["x-content-type-options"]).toBe("nosniff")
  expect(h["permissions-policy"]).toContain("geolocation=(self)")
  expect(h["x-powered-by"]).toBeUndefined()
})
