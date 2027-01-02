import Link from "next/link"
import { headings, plainText, type Doc, type Node } from "@/lib/blog/content"

// Draws a cleaned post body (see cleanDoc) as React elements. Nothing is inserted as HTML.

function Text({ node }: { node: Node }) {
  let el: React.ReactNode = node.text
  for (const m of node.marks ?? []) {
    if (m.type === "bold") el = <strong>{el}</strong>
    else if (m.type === "italic") el = <em>{el}</em>
    else if (m.type === "underline") el = <u>{el}</u>
    else if (m.type === "strike") el = <s>{el}</s>
    else if (m.type === "code") el = <code>{el}</code>
    else if (m.type === "link" && m.attrs?.href) {
      const href = m.attrs.href
      el = href.startsWith("/") ? (
        <Link href={href}>{el}</Link>
      ) : (
        <a href={href} rel="noopener noreferrer" target={href.startsWith("http") ? "_blank" : undefined}>
          {el}
        </a>
      )
    }
  }
  return <>{el}</>
}

function Children({ nodes, ids }: { nodes?: Node[]; ids: Map<Node, string> }) {
  return <>{(nodes ?? []).map((n, i) => <Block key={i} node={n} ids={ids} />)}</>
}

function Block({ node, ids }: { node: Node; ids: Map<Node, string> }) {
  switch (node.type) {
    case "text":
      return <Text node={node} />
    case "hardBreak":
      return <br />
    case "paragraph":
      return node.content?.length ? <p><Children nodes={node.content} ids={ids} /></p> : null
    case "heading": {
      const level = Number(node.attrs?.level ?? 2)
      const H = (level === 3 ? "h3" : level === 4 ? "h4" : "h2") as "h2"
      return (
        <H id={ids.get(node)} className="scroll-mt-24">
          <Children nodes={node.content} ids={ids} />
        </H>
      )
    }
    case "bulletList":
      return <ul><Children nodes={node.content} ids={ids} /></ul>
    case "orderedList":
      return <ol start={Number(node.attrs?.start ?? 1)}><Children nodes={node.content} ids={ids} /></ol>
    case "listItem":
      return <li><Children nodes={node.content} ids={ids} /></li>
    case "blockquote":
      return <blockquote><Children nodes={node.content} ids={ids} /></blockquote>
    case "horizontalRule":
      return <hr />
    case "image":
      return (
        <figure>
          {/* Pictures from our own public store, sized by the browser. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={String(node.attrs?.src)} alt={String(node.attrs?.alt ?? "")} loading="lazy" />
          {node.attrs?.alt ? <figcaption>{String(node.attrs.alt)}</figcaption> : null}
        </figure>
      )
    default:
      return null
  }
}

/** The article body, with ids on headings that match the table of contents. */
export function BlogContent({ doc }: { doc: Doc }) {
  const list = headings(doc)
  const ids = new Map<Node, string>()
  let i = 0
  for (const n of doc.content) if (n.type === "heading" && plainText(n) && list[i]) ids.set(n, list[i++].id)
  return (
    <div className="blog-prose">
      <Children nodes={doc.content} ids={ids} />
    </div>
  )
}
