import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { CallToAction } from "@/components/site/blocks"
import { primaryButton } from "@/components/site/site-header"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { BlogContent } from "@/components/blog/blog-content"
import { PostGrid, PostMeta, TagChips } from "@/components/blog/post-card"
import { headings } from "@/lib/blog/content"
import { getLivePost, getLivePosts, relatedPosts } from "@/lib/blog/data"
import { JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 300

export async function generateStaticParams() {
  return (await getLivePosts()).map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getLivePost((await params).slug)
  if (!post) return {}
  const base = pageMetadata({ title: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, path: `/blog/${post.slug}` })
  return {
    ...base,
    openGraph: { ...base.openGraph, type: "article", publishedTime: post.publishedAt, modifiedTime: post.updatedAt, tags: post.tags, ...(post.coverUrl && { images: [{ url: post.coverUrl, alt: post.coverAlt }] }) },
  }
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getLivePost((await params).slug)
  if (!post) notFound()
  const toc = headings(post.content).filter((h) => h.level === 2)
  const related = await relatedPosts(post)
  const url = `${SITE_URL}/blog/${post.slug}`

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: post.title,
          description: post.seoDescription || post.excerpt,
          url,
          mainEntityOfPage: url,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt,
          author: ORGANIZATION_REF,
          publisher: ORGANIZATION_REF,
          keywords: post.tags.join(", ") || undefined,
          ...(post.coverUrl && { image: post.coverUrl }),
        }}
      />
      <article>
        <header className="mx-auto max-w-3xl px-5 pt-10 sm:pt-14">
          <Breadcrumbs items={[{ name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]} />
          <div className="mt-6">
            <TagChips tags={post.tags} small />
          </div>
          <h1 className="mt-4 text-4xl sm:text-5xl">{post.title}</h1>
          {post.excerpt && <p className="mt-4 text-xl text-muted-foreground">{post.excerpt}</p>}
          <div className="mt-4">
            <PostMeta post={post} />
          </div>
        </header>
        {post.coverUrl && (
          <figure className="mx-auto mt-8 max-w-5xl px-5">
            <div className="relative aspect-[16/9] overflow-hidden rounded-[20px] bg-mist">
              <Image src={post.coverUrl} alt={post.coverAlt} fill priority sizes="(min-width: 1024px) 1000px, 100vw" className="object-cover" />
            </div>
          </figure>
        )}
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:py-14 lg:grid-cols-[1fr_280px]">
          <div className="mx-auto w-full max-w-3xl lg:mx-0">
            <BlogContent doc={post.content} />
          </div>
          <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
            {toc.length > 1 && (
              <nav aria-labelledby="toc" className="rounded-xl bg-surface p-5 ring-1 ring-line">
                <h2 id="toc" className="text-base font-bold">On this page</h2>
                <ol className="mt-3 flex flex-col gap-2">
                  {toc.map((h) => (
                    <li key={h.id}>
                      <a href={`#${h.id}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
            <div className="rounded-xl bg-mist p-5">
              <p className="font-heading text-lg font-extrabold">Need a caregiver?</p>
              <p className="mt-2 text-muted-foreground">Screened caregivers at home, booked and paid online.</p>
              <Link href="/book" className={`${primaryButton} mt-4 w-full`}>
                Request care
              </Link>
              <Link href="/services" className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                See services
              </Link>
            </div>
          </aside>
        </div>
      </article>
      {related.length > 0 && (
        <section aria-labelledby="related" className="mx-auto max-w-6xl px-5 pb-14">
          <h2 id="related" className="text-3xl">Keep reading</h2>
          <div className="mt-6">
            <PostGrid posts={related} />
          </div>
        </section>
      )}
      <CallToAction title="Ready to arrange care?" body="Tell us what you need. It takes a few minutes, and you see every price before you pay." secondary={{ href: "/blog", label: "More guides" }} />
    </>
  )
}
