import { createElement as h } from "react"
import { describe, expect, it, vi } from "vitest"
import { buildLlmsTxt, textOf } from "./llms"

vi.mock("server-only", () => ({}))

const states = [{ state: "Lagos", slug: "lagos", lgas: [{ id: "1", name: "Ikeja", state: "Lagos", slug: "ikeja", stateSlug: "lagos" }] }]
const post = { slug: "a-guide", title: "A guide", excerpt: "What to know.", tags: [], coverUrl: null, coverAlt: "", readingMinutes: 3, publishedAt: "2027-01-01", updatedAt: "2027-01-01" }

describe("llms.txt", () => {
  it("starts with the name and a summary, and links key pages, areas and guides", () => {
    const t = buildLlmsTxt({ site: "https://x.test", rates: null, states, posts: [post] as never })
    expect(t.startsWith("# Loving Keepers\n\n> ")).toBe(true)
    expect(t).toContain("- [Pricing](https://x.test/pricing)")
    expect(t).toContain("[Home care in Lagos State](https://x.test/care-in/lagos): 1 local government areas")
    expect(t).toContain("- [A guide](https://x.test/blog/a-guide): What to know.")
    expect(t).toContain("https://x.test/llms-full.txt")
  })

  it("lists every area and the questions in the full version", () => {
    const faq = [{ title: "Booking", items: [{ q: "Can I book for one day?", a: h("span", null, "Yes. Daily bookings are ", h("a", { href: "/pricing" }, "available"), ".") }] }]
    const t = buildLlmsTxt({ site: "https://x.test", rates: null, states, posts: [], faq, full: true })
    expect(t).toContain("  - [Ikeja](https://x.test/care-in/lagos/ikeja)")
    expect(t).toContain("**Can I book for one day?**\nYes. Daily bookings are available.")
    expect(t).not.toContain("llms-full.txt")
  })

  it("reads the text of simple JSX and skips components", () => {
    const Comp = () => null
    expect(textOf(h("p", null, "One ", h("strong", null, "two"), h(Comp)))).toBe("One two\n")
  })
})
