import { describe, expect, it } from "vitest"
import { autoExcerpt, cleanDoc, headings, readingMinutes, safeHref, slugify, type Doc } from "./content"

const PREFIX = "https://x.supabase.co/storage/v1/object/public/blog-images/"

describe("cleaning a post body", () => {
  it("keeps known blocks and marks, and drops the rest", () => {
    const doc = cleanDoc(
      {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
          { type: "paragraph", content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }, { type: "evil" }] }] },
          { type: "script", content: [{ type: "text", text: "alert(1)" }] },
          { type: "paragraph", content: [{ type: "text", text: "link", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
          { type: "image", attrs: { src: "https://evil.example/x.png", alt: "x" } },
          { type: "image", attrs: { src: `${PREFIX}a.jpg`, alt: "A photo", onerror: "x" } },
        ],
      },
      PREFIX,
    )
    expect(doc.content).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
      { type: "paragraph", content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }] }] },
      { type: "paragraph", content: [{ type: "text", text: "link" }] },
      { type: "image", attrs: { src: `${PREFIX}a.jpg`, alt: "A photo" } },
    ])
  })

  it("accepts only safe links", () => {
    expect(safeHref("https://lovingkeepers.com")).toBe("https://lovingkeepers.com")
    expect(safeHref("/book")).toBe("/book")
    expect(safeHref("mailto:hello@example.com")).toBe("mailto:hello@example.com")
    expect(safeHref("//evil.example")).toBeNull()
    expect(safeHref("javascript:alert(1)")).toBeNull()
  })
})

describe("post helpers", () => {
  const doc: Doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "word ".repeat(440) }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Costs & prices" }] },
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Costs & prices" }] },
    ],
  }
  it("works out reading time, headings and a summary", () => {
    expect(readingMinutes(doc)).toBe(2)
    expect(headings(doc)).toEqual([
      { id: "costs-and-prices", text: "Costs & prices", level: 2 },
      { id: "costs-and-prices-2", text: "Costs & prices", level: 3 },
    ])
    expect(autoExcerpt(doc, 20)).toBe("word word word word…")
  })
  it("makes slugs", () => {
    expect(slugify("How to choose a caregiver?")).toBe("how-to-choose-a-caregiver")
    expect(slugify("  Café & Care  ")).toBe("cafe-and-care")
  })
})
