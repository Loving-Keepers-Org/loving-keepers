import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"
import { BlogContent } from "@/components/blog/blog-content"
import { requireArea } from "@/lib/auth/session"
import { cleanDoc } from "@/lib/blog/content"
import { blogImagePrefix, blogImageUrl } from "@/lib/blog/images"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Preview | Loving Keepers admin", robots: { index: false } }

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") return null
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const db = await createClient()
  const { data: p } = await db.from("blog_posts").select("*").eq("id", id).maybeSingle()
  if (!p) notFound()
  const cover = blogImageUrl(p.cover_path)
  return (
    <>
      <p className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3 font-bold text-amber-900">
        Preview: this is how the post will look. {p.status === "draft" ? "It isn't published yet." : ""}
        <Link href={`/admin/blog/${p.id}`} className="underline underline-offset-4">Back to editing</Link>
      </p>
      <article className="mx-auto max-w-3xl">
        {p.tags.length > 0 && <p className="text-sm font-bold text-primary">{p.tags.join(" · ")}</p>}
        <h1 className="mt-3 text-4xl sm:text-5xl">{p.title || "Untitled post"}</h1>
        {p.excerpt && <p className="mt-4 text-xl text-muted-foreground">{p.excerpt}</p>}
        <p className="mt-4 text-base text-muted-foreground">
          {lagosDate(p.published_at ?? new Date().toISOString())} · {p.reading_minutes} min read
        </p>
        {cover && (
          <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-[20px] bg-mist">
            <Image src={cover} alt={p.cover_alt} fill sizes="768px" className="object-cover" />
          </div>
        )}
        <div className="blog-editorial mt-10">
          <BlogContent doc={cleanDoc(p.content, blogImagePrefix())} />
        </div>
      </article>
    </>
  )
}
