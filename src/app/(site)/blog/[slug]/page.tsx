import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { CallToAction } from "@/components/site/blocks"
import { primaryButton } from "@/components/site/site-header"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { BlogContent } from "@/components/blog/blog-content"
import { PostCover, PostGrid, PostMeta, TagChips } from "@/components/blog/post-card"
import { ArticleToc, ReadingProgress } from "@/components/blog/article-chrome"
import { SERVICE_DETAIL, serviceHref } from "@/content/services"
import { fromLine } from "@/lib/public/from-price"
import { getPublicRates } from "@/lib/public/rates"
import { serviceForTags } from "@/lib/blog/topics"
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
  const [related, rates] = await Promise.all([relatedPosts(post), getPublicRates()])
  const url = `${SITE_URL}/blog/${post.slug}`
  const code = serviceForTags(post.tags)
  const service = code ? rates?.services.find((s) => s.code === code) : undefined
  const price = code && service ? fromLine(rates, code) : null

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
      <ReadingProgress target="article-body" />
      <article>
        <header className="mx-auto max-w-6xl px-5 pt-10 sm:pt-14">
          <Breadcrumbs items={[{ name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]} />
          <div className={`mt-6 grid gap-8 ${post.coverUrl ? "lg:grid-cols-[1.25fr_1fr] lg:items-center" : "max-w-3xl"}`}>
            <div>
              <TagChips tags={post.tags} />
              <h1 className="mt-4 text-4xl leading-tight sm:text-5xl">{post.title}</h1>
              {post.excerpt && <p className="mt-4 text-xl text-muted-foreground">{post.excerpt}</p>}
              <div className="mt-5">
                <PostMeta post={post} byline />
              </div>
            </div>
            {post.coverUrl && <PostCover post={post} priority sizes="(min-width: 1024px) 480px, 100vw" className="aspect-[4/3] rounded-[20px]" />}
          </div>
        </header>

        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:py-14 lg:grid-cols-[220px_minmax(0,1fr)_260px]">
          <div className="hidden lg:block">
            {toc.length > 1 && (
              <div className="sticky top-24">
                <ArticleToc items={toc} />
              </div>
            )}
          </div>

          <div className="min-w-0">
            {toc.length > 1 && (
              <details className="mb-8 rounded-xl bg-surface ring-1 ring-line lg:hidden">
                <summary className="flex min-h-12 cursor-pointer items-center px-5 font-bold">On this page</summary>
                <ol className="flex flex-col gap-2 px-5 pb-5">
                  {toc.map((h) => (
                    <li key={h.id}>
                      <a href={`#${h.id}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{h.text}</a>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            <div id="article-body" className="blog-editorial mx-auto max-w-[680px]">
              <BlogContent doc={post.content} />
            </div>
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            {code && service ? (
              <div className="rounded-xl bg-primary p-5 text-white">
                <p className="font-heading text-lg font-extrabold text-white">{service.name}</p>
                <p className="mt-2 text-sm text-white/85">{SERVICE_DETAIL[code]?.summary ?? service.description}</p>
                {price && <p className="mt-3 font-bold text-white">{price}</p>}
                <Link href={serviceHref(code)} className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-full bg-white px-4 font-bold text-foreground hover:bg-white/90">
                  See the service <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
            ) : null}
            <div className="rounded-xl bg-mist p-5">
              <p className="font-heading text-lg font-extrabold">Need a caregiver?</p>
              <p className="mt-2 text-sm text-muted-foreground">Screened caregivers at home, booked and paid online.</p>
              <Link href="/book" className={`${primaryButton} mt-4 w-full`}>
                Request care
              </Link>
              {!service && (
                <Link href="/services" className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                  See services
                </Link>
              )}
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
