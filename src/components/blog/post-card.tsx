import Image from "next/image"
import Link from "next/link"
import { topicHref, type PostCard as Card } from "@/lib/blog/data"
import { lagosDate } from "@/lib/dates"

export function PostMeta({ post }: { post: Pick<Card, "publishedAt" | "readingMinutes"> }) {
  return (
    <p className="text-base text-muted-foreground">
      <time dateTime={post.publishedAt}>{lagosDate(post.publishedAt)}</time> · {post.readingMinutes} min read
    </p>
  )
}

export function TagChips({ tags, small = false }: { tags: string[]; small?: boolean }) {
  if (!tags.length) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <li key={t}>
          <Link href={topicHref(t)} className={`inline-flex items-center rounded-full bg-primary/10 font-bold text-primary hover:bg-primary/15 ${small ? "min-h-8 px-3 text-sm" : "min-h-11 px-4"}`}>
            {t}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Cover({ post, sizes, className = "" }: { post: Card; sizes: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-mist ${className}`}>
      {post.coverUrl ? (
        <Image src={post.coverUrl} alt={post.coverAlt} fill sizes={sizes} className="object-cover" />
      ) : (
        <div aria-hidden className="flex h-full items-center justify-center bg-gradient-to-br from-primary/15 to-mist p-6">
          <span className="text-center font-heading text-xl font-extrabold text-primary/60">{post.tags[0] ?? "Loving Keepers guide"}</span>
        </div>
      )}
    </div>
  )
}

export function PostCard({ post }: { post: Card }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl bg-surface ring-1 ring-line hover:ring-foreground">
      <Cover post={post} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="aspect-[16/9]" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="text-xl">
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 group-hover:underline">
            {post.title}
          </Link>
        </h3>
        {post.excerpt && <p className="line-clamp-3 text-muted-foreground">{post.excerpt}</p>}
        <div className="mt-auto pt-2">
          <PostMeta post={post} />
        </div>
      </div>
    </article>
  )
}

export function FeaturedPost({ post }: { post: Card }) {
  return (
    <article className="group relative grid overflow-hidden rounded-[20px] bg-surface ring-1 ring-line hover:ring-foreground lg:grid-cols-[1.2fr_1fr]">
      <Cover post={post} sizes="(min-width: 1024px) 640px, 100vw" className="aspect-[16/9] lg:aspect-auto lg:min-h-80" />
      <div className="flex flex-col justify-center gap-4 p-6 sm:p-10">
        <p className="font-bold text-primary">Latest</p>
        <h2 className="text-3xl sm:text-4xl">
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 group-hover:underline">
            {post.title}
          </Link>
        </h2>
        {post.excerpt && <p className="text-lg text-muted-foreground">{post.excerpt}</p>}
        <PostMeta post={post} />
      </div>
    </article>
  )
}

export function PostGrid({ posts }: { posts: Card[] }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <li key={p.slug}>
          <PostCard post={p} />
        </li>
      ))}
    </ul>
  )
}
