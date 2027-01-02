import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Pager } from "@/components/admin/pager"
import { paging } from "@/lib/admin/paging"
import { FileText, Plus } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { requireArea } from "@/lib/auth/session"
import { blogImageUrl } from "@/lib/blog/images"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import { createPost } from "./actions"

export const metadata: Metadata = { title: "Blog | Loving Keepers admin" }

const FILTERS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
] as const
type Filter = (typeof FILTERS)[number]["key"]

export default async function AdminBlogPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <p className="rounded-xl bg-card p-6 text-muted-foreground">Only admins can write and publish blog posts.</p>
  const { show, q, page } = await searchParams
  const pg = paging(page, 20)
  const filter: Filter = FILTERS.some((f) => f.key === show) ? (show as Filter) : "all"
  const search = (q ?? "").trim().slice(0, 80)

  const db = await createClient()
  const { data, error } = await db
    .from("blog_posts")
    .select("id, title, slug, excerpt, cover_path, status, published_at, updated_at, reading_minutes, tags")
    .order("updated_at", { ascending: false })
    .limit(500)
  const now = Date.now()
  const kind = (p: { status: string; published_at: string | null }): Exclude<Filter, "all"> =>
    p.status === "draft" ? "draft" : p.published_at && new Date(p.published_at).getTime() > now ? "scheduled" : "published"
  const all = data ?? []
  const counts = { all: all.length, draft: 0, scheduled: 0, published: 0 }
  for (const p of all) counts[kind(p)]++
  const rows = all
    .filter((p) => filter === "all" || kind(p) === filter)
    .filter((p) => !search || `${p.title} ${p.tags.join(" ")}`.toLowerCase().includes(search.toLowerCase()))
  const pageRows = rows.slice(pg.from, pg.to + 1)

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Blog</h1>
        <form action={createPost}>
          <Button type="submit">
            <Plus aria-hidden /> New post
          </Button>
        </form>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Post status">
          <ul className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <li key={f.key}>
                <Link
                  href={`/admin/blog?show=${f.key}${search ? `&q=${encodeURIComponent(search)}` : ""}`}
                  aria-current={f.key === filter ? "page" : undefined}
                  className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-bold", f.key === filter ? "border-primary bg-primary text-primary-foreground" : "border-input bg-surface hover:bg-mist")}
                >
                  {f.label} <span className="font-normal">({counts[f.key]})</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form role="search" className="flex gap-2">
          <input type="hidden" name="show" value={filter} />
          <label htmlFor="q" className="sr-only">
            Search posts
          </label>
          <input id="q" name="q" defaultValue={search} placeholder="Search titles and topics" className="min-h-11 w-64 rounded-full border border-input bg-surface px-4 text-base focus-visible:outline-3 focus-visible:outline-ring" />
        </form>
      </div>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">The posts could not be loaded. Refresh the page.</p>
      ) : !rows.length ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-xl bg-card p-10 text-center ring-1 ring-line">
          <FileText aria-hidden className="size-10 text-primary" />
          <p className="text-lg font-bold">{all.length ? "No posts match." : "No posts yet"}</p>
          {!all.length && <p className="max-w-[45ch] text-muted-foreground">Guides help families find Loving Keepers on Google. Start with a question families often ask you.</p>}
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {pageRows.map((p) => {
            const k = kind(p)
            const cover = blogImageUrl(p.cover_path)
            return (
              <li key={p.id}>
                <Link href={`/admin/blog/${p.id}`} className="flex gap-4 rounded-xl bg-card p-4 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring">
                  <div className="relative hidden aspect-[16/10] w-36 shrink-0 overflow-hidden rounded-lg bg-mist sm:block">
                    {cover && <Image src={cover} alt="" fill sizes="144px" className="object-cover" />}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-bold", k === "published" ? "bg-primary/10 text-primary" : k === "scheduled" ? "bg-amber-100 text-amber-900" : "bg-mist text-muted-foreground")}>
                        {k === "published" ? "Published" : k === "scheduled" ? "Scheduled" : "Draft"}
                      </span>
                      <span className="truncate text-lg font-bold">{p.title || "Untitled post"}</span>
                    </span>
                    {p.excerpt && <span className="line-clamp-1 text-muted-foreground">{p.excerpt}</span>}
                    <span className="text-base text-muted-foreground">
                      {k === "published" && p.published_at ? `Published ${lagosDate(p.published_at)}` : k === "scheduled" && p.published_at ? `Goes live ${lagosDateTime(p.published_at)}` : `Edited ${lagosDateTime(p.updated_at)}`}
                      {` · ${p.reading_minutes} min read`}
                      {p.tags.length > 0 && ` · ${p.tags.join(", ")}`}
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <Pager path="/admin/blog" params={{ show: filter === "all" ? null : filter, q: search || null }} page={pg.page} size={pg.size} total={rows.length} noun="posts" />
    </>
  )
}
