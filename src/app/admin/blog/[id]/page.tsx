import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { PostEditor } from "@/components/admin/blog/post-editor"
import { requireArea } from "@/lib/auth/session"
import { cleanDoc } from "@/lib/blog/content"
import { blogImagePrefix } from "@/lib/blog/images"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Edit post | Loving Keepers admin" }

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <p className="rounded-xl bg-card p-6 text-muted-foreground">Only admins can write and publish blog posts.</p>
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const db = await createClient()
  const [{ data: p }, { data: tagRows }] = await Promise.all([db.from("blog_posts").select("*").eq("id", id).maybeSingle(), db.from("blog_posts").select("tags").limit(500)])
  if (!p) notFound()
  const allTags = [...new Set((tagRows ?? []).flatMap((r) => r.tags))].sort()
  return (
    <PostEditor
      key={p.id}
      allTags={allTags}
      post={{
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        content: cleanDoc(p.content, blogImagePrefix()),
        coverPath: p.cover_path,
        coverAlt: p.cover_alt,
        tags: p.tags,
        seoTitle: p.seo_title,
        seoDescription: p.seo_description,
        status: p.status,
        publishedAt: p.published_at,
        updatedAt: p.updated_at,
      }}
    />
  )
}
