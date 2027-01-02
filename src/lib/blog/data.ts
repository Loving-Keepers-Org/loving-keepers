import "server-only"
import { cache } from "react"
import { cleanDoc, slugify, type Doc } from "@/lib/blog/content"
import { blogImagePrefix, blogImageUrl } from "@/lib/blog/images"
import { createPublicClient } from "@/lib/supabase/public"

// Published posts for the public blog. Row level security already hides drafts and posts scheduled
// for later; these read as a visitor, so pages can be cached and rebuilt in the background.

export type PostCard = {
  slug: string
  title: string
  excerpt: string
  coverUrl: string | null
  coverAlt: string
  tags: string[]
  readingMinutes: number
  publishedAt: string
  updatedAt: string
}
export type Post = PostCard & { content: Doc; seoTitle: string; seoDescription: string }

const CARD = "slug, title, excerpt, cover_path, cover_alt, tags, reading_minutes, published_at, updated_at"

type CardRow = {
  slug: string
  title: string
  excerpt: string
  cover_path: string | null
  cover_alt: string
  tags: string[]
  reading_minutes: number
  published_at: string | null
  updated_at: string
}

function toCard(r: CardRow): PostCard {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    coverUrl: blogImageUrl(r.cover_path),
    coverAlt: r.cover_alt,
    tags: r.tags,
    readingMinutes: r.reading_minutes,
    publishedAt: r.published_at ?? r.updated_at,
    updatedAt: r.updated_at,
  }
}

export const getLivePosts = cache(async (): Promise<PostCard[]> => {
  const db = createPublicClient()
  if (!db) return []
  const { data } = await db.from("blog_posts").select(CARD).order("published_at", { ascending: false }).limit(500)
  return (data ?? []).map(toCard)
})

/** A topic's address is its tag as a slug: "Elderly care" is /blog/topic/elderly-care. */
export function topicHref(tag: string) {
  return `/blog/topic/${slugify(tag)}`
}

/** The tag a topic slug stands for, and its posts. */
export async function getTopic(slug: string): Promise<{ tag: string; posts: PostCard[] } | null> {
  const posts = (await getLivePosts()).filter((p) => p.tags.some((t) => slugify(t) === slug))
  if (!posts.length) return null
  return { tag: posts[0].tags.find((t) => slugify(t) === slug)!, posts }
}

/** Posts sharing the most tags with this one, newest first. */
export async function relatedPosts(post: PostCard, limit = 3): Promise<PostCard[]> {
  const mine = new Set(post.tags)
  return (await getLivePosts())
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, score: p.tags.filter((t) => mine.has(t)).length }))
    .sort((a, b) => b.score - a.score || b.p.publishedAt.localeCompare(a.p.publishedAt))
    .slice(0, limit)
    .map((x) => x.p)
}

export const getLivePost = cache(async (slug: string): Promise<Post | null> => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null
  const db = createPublicClient()
  if (!db) return null
  const { data } = await db.from("blog_posts").select(`${CARD}, content, seo_title, seo_description`).eq("slug", slug).maybeSingle()
  if (!data) return null
  return { ...toCard(data), content: cleanDoc(data.content, blogImagePrefix()), seoTitle: data.seo_title, seoDescription: data.seo_description }
})

/** Every tag in use, most used first. */
export function tagCounts(posts: PostCard[]): { tag: string; count: number }[] {
  const m = new Map<string, number>()
  for (const p of posts) for (const t of p.tags) m.set(t, (m.get(t) ?? 0) + 1)
  return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}
