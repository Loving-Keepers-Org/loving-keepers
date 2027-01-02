"use client"

import { useEffect, useState } from "react"

// The moving parts of an article page: the reading bar along the top and the contents list that
// follows the section being read. Both only read the page; the article itself is server HTML.

function useScroll(fn: () => void) {
  useEffect(() => {
    let frame = 0
    const run = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fn) }
    run()
    window.addEventListener("scroll", run, { passive: true })
    window.addEventListener("resize", run)
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", run); window.removeEventListener("resize", run) }
  }, [fn])
}

/** A thin bar at the top of the window showing how much of the element `target` has been read. */
export function ReadingProgress({ target }: { target: string }) {
  const [done, setDone] = useState(0)
  const [update] = useState(() => () => {
    const el = document.getElementById(target)
    if (!el) return
    const box = el.getBoundingClientRect()
    const total = box.height - window.innerHeight
    setDone(total <= 0 ? (box.top <= 0 ? 1 : 0) : Math.min(1, Math.max(0, -box.top / total)))
  })
  useScroll(update)
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1">
      <div className="h-full origin-left bg-primary transition-transform duration-75" style={{ transform: `scaleX(${done})` }} />
    </div>
  )
}

/** The article's sections, with the one being read marked. */
export function ArticleToc({ items, title = "On this page" }: { items: { id: string; text: string }[]; title?: string }) {
  const [active, setActive] = useState(items[0]?.id)
  const [update] = useState(() => () => {
    let current = items[0]?.id
    for (const h of items) {
      const el = document.getElementById(h.id)
      if (el && el.getBoundingClientRect().top < 140) current = h.id
    }
    setActive(current)
  })
  useScroll(update)
  return (
    <nav aria-labelledby="toc-title" className="rounded-xl bg-surface p-4 ring-1 ring-line">
      <p id="toc-title" className="px-3 font-bold">{title}</p>
      <ol className="mt-2 flex flex-col gap-0.5">
        {items.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              aria-current={active === h.id ? "location" : undefined}
              className={`block rounded-lg px-3 py-2 text-sm leading-snug ${active === h.id ? "bg-primary/10 font-bold text-primary" : "text-muted-foreground hover:bg-mist hover:text-foreground"}`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
