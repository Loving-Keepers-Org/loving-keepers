"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Clock, Search, X } from "lucide-react"
import type { PostCard } from "@/lib/blog/data"
import { topicHref, topicIcon } from "@/lib/blog/topics"
import { PostGrid } from "@/components/blog/post-card"

// The blog home: search and topic filters work on the posts already on the page, so there is no
// extra request and the full list is in the HTML for search engines.

const PAGE = 12

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9₦]+/).filter(Boolean)

export function GuideHub({ posts, topics, start }: { posts: PostCard[]; topics: { tag: string; count: number }[]; start: PostCard[] }) {
  const [query, setQuery] = useState("")
  const [topic, setTopic] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)

  const index = useMemo(() => posts.map((p) => ({ p, text: words(`${p.title} ${p.excerpt} ${p.tags.join(" ")}`).join(" ") })), [posts])
  const terms = words(query)
  const searching = terms.length > 0
  const found = searching ? index.filter((x) => terms.every((t) => x.text.includes(t))).map((x) => x.p) : []
  const listed = topic ? posts.filter((p) => p.tags.includes(topic)) : posts

  return (
    <>
      <section className="bg-primary text-white">
        <div className="mx-auto max-w-6xl px-5 pt-12 pb-20 text-center sm:pt-16 sm:pb-24">
          <p className="font-bold text-white/80">Care guides</p>
          <h1 className="mx-auto mt-2 max-w-3xl text-4xl text-white sm:text-5xl">Answers for every stage of caring</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-white/85">Practical, plain-English guides for families in Nigeria looking after older parents, new mothers, children and loved ones with extra needs.</p>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="mx-auto mt-8 flex max-w-xl items-center gap-3 rounded-full bg-white px-5 text-left shadow-lg focus-within:ring-4 focus-within:ring-white/40">
            <Search aria-hidden className="size-5 shrink-0 text-primary" />
            <label htmlFor="guide-search" className="sr-only">Search guides</label>
            <input
              id="guide-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides, e.g. hospital"
              className="min-h-13 w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-mist" aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </form>
        </div>
      </section>

      <div className="mx-auto -mt-10 max-w-6xl px-5">
        <nav aria-label="Topics">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {topics.slice(0, 8).map((t) => {
              const Icon = topicIcon(t.tag)
              return (
                <li key={t.tag}>
                  <Link href={topicHref(t.tag)} className="flex h-full flex-col items-start gap-3 rounded-xl bg-surface p-4 shadow-sm ring-1 ring-line hover:ring-primary sm:flex-row sm:items-center">
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold leading-tight">{t.tag}</span>
                      <span className="text-sm text-muted-foreground">
                        {t.count} {t.count === 1 ? "guide" : "guides"}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        {searching ? (
          <section aria-live="polite">
            <h2 className="text-3xl">
              {found.length ? `${found.length} ${found.length === 1 ? "guide" : "guides"} for “${query.trim()}”` : `No guides for “${query.trim()}” yet`}
            </h2>
            {found.length ? (
              <div className="mt-6">
                <PostGrid posts={found} />
              </div>
            ) : (
              <p className="mt-3 max-w-[60ch] text-muted-foreground">
                Try a shorter word, or pick a topic above. Our{" "}
                <Link href="/faq" className="font-bold text-foreground underline underline-offset-4">questions page</Link> may also help.
              </p>
            )}
            <button type="button" onClick={() => setQuery("")} className="mt-8 font-bold underline underline-offset-4">
              Show all guides
            </button>
          </section>
        ) : (
          <>
            {start.length > 0 && (
              <section aria-labelledby="start" className="rounded-2xl bg-mist p-6 sm:p-8">
                <h2 id="start" className="text-2xl">New to arranging care? Start here</h2>
                <ol className="mt-5 grid gap-4 md:grid-cols-3">
                  {start.map((p, i) => (
                    <li key={p.slug}>
                      <Link href={`/blog/${p.slug}`} className="group flex h-full flex-col rounded-xl bg-surface p-5 ring-1 ring-line hover:ring-primary">
                        <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                        <span className="mt-3 font-bold leading-snug group-hover:underline">{p.title}</span>
                        <span className="mt-auto flex items-center gap-1 pt-3 text-sm text-muted-foreground">
                          <Clock aria-hidden className="size-4" /> {p.readingMinutes} min read
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section aria-labelledby="all" className={start.length ? "mt-14" : ""}>
              <div className="flex flex-col gap-4">
                <h2 id="all" className="text-3xl">All guides</h2>
                {topics.length > 1 && (
                  <div role="group" aria-label="Filter by topic" className="flex flex-wrap gap-2">
                    {[null, ...topics.map((t) => t.tag)].map((t) => (
                      <button
                        key={t ?? "all"}
                        type="button"
                        aria-pressed={topic === t}
                        onClick={() => { setTopic(t); setShown(PAGE) }}
                        className={`min-h-10 rounded-full px-4 text-sm font-bold ${topic === t ? "bg-foreground text-white" : "bg-surface ring-1 ring-line hover:ring-foreground"}`}
                      >
                        {t ?? "All"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-6">
                <PostGrid posts={listed.slice(0, shown)} />
              </div>
              {listed.length > shown && (
                <div className="mt-8 text-center">
                  <button type="button" onClick={() => setShown((n) => n + PAGE)} className="inline-flex min-h-11 items-center rounded-full bg-surface px-6 font-bold ring-1 ring-line hover:ring-foreground">
                    Show more guides
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </>
  )
}
