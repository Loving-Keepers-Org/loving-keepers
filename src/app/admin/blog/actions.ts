"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { pingIndexNow } from "@/lib/seo/indexnow"
import { redirect } from "next/navigation"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { autoExcerpt, cleanDoc, readingMinutes, slugify } from "@/lib/blog/content"
import { BLOG_BUCKET, blogImagePrefix, blogImageUrl } from "@/lib/blog/images"
import { createClient } from "@/lib/supabase/server"
import type { Json } from "@/lib/supabase/database.types"
import type { ActionResult } from "@/lib/validation/auth"

// The blog editor's saves. Every change runs as the signed-in admin through the access rules, so the
// audit log records who made it. Coordinators can't edit the blog.

async function admin() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
  return { db: await createClient(), profileId: access.session.profile.id }
}

function refresh(slug?: string | null) {
  revalidatePath("/admin/blog")
  revalidatePath("/blog")
  revalidatePath("/blog/topic/[slug]", "page")
  revalidatePath("/sitemap.xml")
  revalidatePath("/blog/rss.xml")
  if (slug) revalidatePath(`/blog/${slug}`)
}

/** Tells search engines about a live post that changed, appeared or went away. */
function announce(...slugs: string[]) {
  after(() => pingIndexNow([...slugs.map((s) => `/blog/${s}`), "/blog"]))
}

const FAILED = "That did not save. Check your connection and try again."
const uuid = z.uuid()
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export async function createPost() {
  const { db, profileId } = await admin()
  const { data, error } = await db
    .from("blog_posts")
    .insert({ slug: `draft-${randomUUID().slice(0, 8)}`, author_profile_id: profileId })
    .select("id")
    .single()
  if (error || !data) throw new Error("The post could not be created")
  revalidatePath("/admin/blog")
  redirect(`/admin/blog/${data.id}`)
}

const saveSchema = z.object({
  id: uuid,
  title: z.string().trim().max(160),
  slug: z.string().trim().max(100),
  excerpt: z.string().trim().max(300),
  content: z.unknown(),
  coverPath: z.string().max(300).nullable(),
  coverAlt: z.string().trim().max(200),
  tags: z.array(z.string().trim().min(1).max(40)).max(8),
  seoTitle: z.string().trim().max(70),
  seoDescription: z.string().trim().max(170),
})
export type SaveInput = z.input<typeof saveSchema>
export type SaveResult = ActionResult & { slug?: string; updatedAt?: string }

export async function savePost(input: SaveInput): Promise<SaveResult> {
  const parsed = saveSchema.safeParse(input)
  if (!parsed.success) {
    const f = parsed.error.issues[0]?.path[0]
    return { ok: false, message: "Something is too long.", fieldErrors: typeof f === "string" ? { [f]: "This is too long." } : undefined }
  }
  const p = parsed.data
  const { db } = await admin()
  const { data: current } = await db.from("blog_posts").select("slug, status").eq("id", p.id).maybeSingle()
  if (!current) return { ok: false, message: "This post no longer exists." }

  // The web address: as typed, else from the title, else what it was.
  const slug = (p.slug ? slugify(p.slug) : "") || (current.slug.startsWith("draft-") && p.title ? slugify(p.title) : "") || current.slug
  if (!SLUG.test(slug)) return { ok: false, fieldErrors: { slug: "Use lowercase letters, numbers and dashes." } }
  if (slug !== current.slug) {
    const { data: taken } = await db.from("blog_posts").select("id").eq("slug", slug).neq("id", p.id).maybeSingle()
    if (taken) return { ok: false, fieldErrors: { slug: "Another post already uses this address." } }
  }
  if (current.status === "published" && p.title.length < 3) return { ok: false, fieldErrors: { title: "A published post needs a title." } }

  const folder = `posts/${p.id}/`
  if (p.coverPath && (!p.coverPath.startsWith(folder) || p.coverPath.includes(".."))) return { ok: false, message: "That cover picture isn't from this post." }

  const content = cleanDoc(p.content, blogImagePrefix())
  const tags = [...new Map(p.tags.map((t) => [t.toLowerCase(), t])).values()]
  const { data, error } = await db
    .from("blog_posts")
    .update({
      title: p.title,
      slug,
      excerpt: p.excerpt,
      content: content as unknown as NonNullable<Json>,
      cover_path: p.coverPath,
      cover_alt: p.coverAlt,
      tags,
      seo_title: p.seoTitle,
      seo_description: p.seoDescription,
      reading_minutes: readingMinutes(content),
    })
    .eq("id", p.id)
    .select("slug, updated_at")
    .single()
  if (error || !data) return { ok: false, message: FAILED }
  if (current.status === "published") {
    refresh(data.slug)
    if (current.slug !== data.slug) revalidatePath(`/blog/${current.slug}`)
    announce(data.slug, ...(current.slug !== data.slug ? [current.slug] : []))
  } else revalidatePath("/admin/blog")
  return { ok: true, slug: data.slug, updatedAt: data.updated_at }
}

/** Publish now, schedule for a Lagos date and time, or take a post back to draft. */
export async function setStatus(input: { id: string; action: "publish" | "schedule" | "unpublish"; date?: string; time?: string }): Promise<ActionResult & { publishedAt?: string | null }> {
  const parsed = z
    .object({ id: uuid, action: z.enum(["publish", "schedule", "unpublish"]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), time: z.string().regex(/^\d{2}:\d{2}$/).optional() })
    .safeParse(input)
  if (!parsed.success) return { ok: false, message: "Choose a date and time." }
  const { id, action, date, time } = parsed.data
  const { db } = await admin()
  const { data: post } = await db.from("blog_posts").select("slug, title, excerpt, content").eq("id", id).maybeSingle()
  if (!post) return { ok: false, message: "This post no longer exists." }

  if (action === "unpublish") {
    const { error } = await db.from("blog_posts").update({ status: "draft", published_at: null }).eq("id", id)
    if (error) return { ok: false, message: FAILED }
    refresh(post.slug)
    announce(post.slug)
    return { ok: true, publishedAt: null }
  }

  if (post.title.trim().length < 3) return { ok: false, fieldErrors: { title: "Give the post a title first." } }
  if (post.slug.startsWith("draft-")) return { ok: false, fieldErrors: { slug: "Give the post its web address first." } }
  let at = new Date()
  if (action === "schedule") {
    if (!date || !time) return { ok: false, message: "Choose a date and time." }
    at = new Date(`${date}T${time}:00+01:00`) // Lagos time
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000) return { ok: false, message: "Choose a time in the future." }
  }
  const excerpt = post.excerpt || autoExcerpt(cleanDoc(post.content, blogImagePrefix()))
  const { error } = await db.from("blog_posts").update({ status: "published", published_at: at.toISOString(), excerpt }).eq("id", id)
  if (error) return { ok: false, message: FAILED }
  refresh(post.slug)
  if (action === "publish") announce(post.slug)
  return { ok: true, publishedAt: at.toISOString() }
}

export async function deletePost(id: string) {
  if (!uuid.safeParse(id).success) return
  const { db } = await admin()
  const { data: post } = await db.from("blog_posts").select("slug").eq("id", id).maybeSingle()
  const { error } = await db.from("blog_posts").delete().eq("id", id)
  if (error) throw new Error("The post could not be deleted")
  const { data: files } = await db.storage.from(BLOG_BUCKET).list(`posts/${id}`, { limit: 1000 })
  if (files?.length) await db.storage.from(BLOG_BUCKET).remove(files.map((f) => `posts/${id}/${f.name}`))
  refresh(post?.slug)
  if (post?.slug && !post.slug.startsWith("draft-")) announce(post.slug)
  redirect("/admin/blog")
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

/** A one-time link the browser uploads a picture to, in this post's folder of the public blog bucket. */
export async function createImageUpload(input: { postId: string; contentType: string; size: number }) {
  if (!uuid.safeParse(input.postId).success) return { ok: false as const, message: "Save the post first." }
  if (!EXT[input.contentType]) return { ok: false as const, message: "Use a JPG, PNG or WebP picture." }
  if (input.size > 5 * 1024 * 1024) return { ok: false as const, message: "The picture must be under 5 MB." }
  const { db } = await admin()
  const path = `posts/${input.postId}/${randomUUID()}.${EXT[input.contentType]}`
  const { data, error } = await db.storage.from(BLOG_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return { ok: false as const, message: "We could not start the upload. Try again." }
  return { ok: true as const, path: data.path, token: data.token, url: blogImageUrl(data.path)! }
}
