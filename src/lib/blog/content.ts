// Blog post bodies are the editor's document (Tiptap JSON). This file keeps only what the site knows
// how to draw safely, and works out reading time, the table of contents and plain text from it.
// Pure functions: used by the editor, the server actions and the public pages alike.

export type Mark = { type: "bold" | "italic" | "underline" | "strike" | "code" | "link"; attrs?: { href: string } }
export type Node = {
  type: string
  attrs?: Record<string, unknown>
  content?: Node[]
  text?: string
  marks?: Mark[]
}
export type Doc = { type: "doc"; content: Node[] }

export const EMPTY_DOC: Doc = { type: "doc", content: [] }

const BLOCKS = new Set(["paragraph", "heading", "bulletList", "orderedList", "listItem", "blockquote", "horizontalRule", "image", "hardBreak", "text"])
const MARKS = new Set(["bold", "italic", "underline", "strike", "code", "link"])
const MAX_NODES = 20000

/** A link the site will follow: web pages, email, phone, or a page on this site. */
export function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null
  const h = href.trim()
  if (/^(https?:\/\/|mailto:|tel:)/i.test(h)) return h.slice(0, 2000)
  if (/^\/(?!\/)/.test(h) || h.startsWith("#")) return h.slice(0, 2000)
  return null
}

/**
 * Keeps only known blocks, marks and attributes. Images must come from our blog picture store
 * (`imagePrefix`); links must be safe. Anything else is dropped.
 */
export function cleanDoc(input: unknown, imagePrefix: string): Doc {
  let count = 0
  const walk = (n: unknown): Node | null => {
    if (!n || typeof n !== "object" || ++count > MAX_NODES) return null
    const node = n as Node
    if (!BLOCKS.has(node.type)) return null
    if (node.type === "text") {
      const text = typeof node.text === "string" ? node.text.slice(0, 20000) : ""
      if (!text) return null
      const marks = (Array.isArray(node.marks) ? node.marks : [])
        .filter((m) => m && MARKS.has(m.type))
        .map((m): Mark | null => {
          if (m.type !== "link") return { type: m.type }
          const href = safeHref(m.attrs?.href)
          return href ? { type: "link", attrs: { href } } : null
        })
        .filter((m): m is Mark => m !== null)
      return marks.length ? { type: "text", text, marks } : { type: "text", text }
    }
    if (node.type === "image") {
      const src = typeof node.attrs?.src === "string" ? node.attrs.src : ""
      if (!src.startsWith(imagePrefix) || src.includes("..")) return null
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt.slice(0, 200) : ""
      return { type: "image", attrs: { src, alt } }
    }
    if (node.type === "horizontalRule" || node.type === "hardBreak") return { type: node.type }
    const content = (Array.isArray(node.content) ? node.content : []).map(walk).filter((c): c is Node => c !== null)
    if (node.type === "heading") {
      const level = Number(node.attrs?.level)
      return { type: "heading", attrs: { level: level === 3 || level === 4 ? level : 2 }, content }
    }
    if (node.type === "orderedList") {
      const start = Number(node.attrs?.start)
      return { type: "orderedList", attrs: { start: Number.isInteger(start) && start > 0 ? start : 1 }, content }
    }
    return { type: node.type, content }
  }
  const root = input as Doc | null
  const content = root && root.type === "doc" && Array.isArray(root.content) ? root.content.map(walk).filter((c): c is Node => c !== null) : []
  return { type: "doc", content }
}

/** All the words in a node, with blocks separated by spaces. */
export function plainText(n: Node | Doc): string {
  if ("text" in n && typeof n.text === "string") return n.text
  return (n.content ?? []).map((c) => plainText(c)).join(" ").replace(/\s+/g, " ").trim()
}

export function wordCount(doc: Doc): number {
  const t = plainText(doc)
  return t ? t.split(/\s+/).length : 0
}

/** At about 220 words a minute, at least 1. */
export function readingMinutes(doc: Doc): number {
  return Math.max(1, Math.min(240, Math.round(wordCount(doc) / 220)))
}

/** "How to choose a caregiver?" → "how-to-choose-a-caregiver" */
export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "")
}

/** The headings, for the table of contents, with the ids the renderer gives them. */
export function headings(doc: Doc): { id: string; text: string; level: number }[] {
  const seen = new Map<string, number>()
  return doc.content
    .filter((n) => n.type === "heading")
    .map((n) => {
      const text = plainText(n)
      const base = slugify(text) || "section"
      const k = seen.get(base) ?? 0
      seen.set(base, k + 1)
      return { id: k ? `${base}-${k + 1}` : base, text, level: Number(n.attrs?.level ?? 2) }
    })
    .filter((h) => h.text)
}

/** The first paragraph's words, for a summary when the writer left the excerpt empty. */
export function autoExcerpt(doc: Doc, max = 180): string {
  const p = doc.content.find((n) => n.type === "paragraph" && plainText(n))
  const t = p ? plainText(p) : ""
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  // Drop a word cut in half, unless that would leave nothing.
  const whole = /\s/.test(t[max - 1] ?? " ") ? cut : cut.replace(/\s+\S*$/, "")
  return `${(whole || cut).trimEnd()}…`
}
