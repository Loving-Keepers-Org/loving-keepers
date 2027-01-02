import Image from "next/image"
import Link from "next/link"
import type { PostCard as Card } from "@/lib/blog/data"
import { lagosDate } from "@/lib/dates"
import { topicHref, topicIcon } from "@/lib/blog/topics"

// Shared by server pages and the blog home's search, so nothing here may be server-only.

export function PostMeta({ post, byline = false }: { post: Pick<Card, "publishedAt" | "readingMinutes">; byline?: boolean }) {
  return (
    <p className="text-base text-muted-foreground">
      {byline && "By the Loving Keepers team · "}
      <time dateTime={post.publishedAt}>{lagosDate(post.publishedAt)}</time> · {post.readingMinutes} min read
    </p>
  )
}

export function TagChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <li key={t}>
          <Link href={topicHref(t)} className="inline-flex min-h-8 items-center rounded-full bg-primary/10 px-3 text-sm font-bold text-primary hover:bg-primary/15">
            {t}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function PostCover({ post, sizes, className = "", priority = false }: { post: Card; sizes: string; className?: string; priority?: boolean }) {
  const Icon = topicIcon(post.tags[0])
  return (
    <div className={`relative overflow-hidden bg-mist ${className}`}>
      {post.coverUrl ? (
        <Image src={post.coverUrl} alt={post.coverAlt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div aria-hidden className="flex h-full items-center justify-center bg-gradient-to-br from-primary/15 to-mist">
          <Icon className="size-10 text-primary/50" />
        </div>
      )}
    </div>
  )
}

export function PostCard({ post }: { post: Card }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl bg-surface ring-1 ring-line hover:ring-primary">
      <PostCover post={post} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="aspect-[16/9]" />
      <div className="flex flex-1 flex-col p-5">
        {post.tags[0] && <p className="text-sm font-bold text-primary">{post.tags[0]}</p>}
        <h3 className="mt-1 text-lg leading-snug">
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 group-hover:underline">
            {post.title}
          </Link>
        </h3>
        {post.excerpt && <p className="mt-2 line-clamp-2 text-muted-foreground">{post.excerpt}</p>}
        <p className="mt-auto pt-3 text-sm text-muted-foreground">{post.readingMinutes} min read</p>
      </div>
    </article>
  )
}

export function PostGrid({ posts }: { posts: Card[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <li key={p.slug}>
          <PostCard post={p} />
        </li>
      ))}
    </ul>
  )
}
