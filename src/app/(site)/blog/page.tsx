import Link from "next/link"
import { CallToAction } from "@/components/site/blocks"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { FeaturedPost, PostGrid } from "@/components/blog/post-card"
import { getLivePosts, tagCounts, topicHref } from "@/lib/blog/data"
import { JsonLd, ORGANIZATION_REF, SITE_URL } from "@/lib/seo/json-ld"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 300

export const metadata = {
  ...pageMetadata({
    title: "Blog: guides to care at home",
    description: "Practical guides for families arranging care at home in Nigeria: caring for older parents, new mothers, children and loved ones with special needs.",
    path: "/blog",
  }),
  alternates: { canonical: "/blog", types: { "application/rss+xml": "/blog/rss.xml" } },
}

export default async function BlogPage() {
  const posts = await getLivePosts()
  const [first, ...rest] = posts
  const topics = tagCounts(posts)
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Blog", name: "Loving Keepers blog", url: `${SITE_URL}/blog`, publisher: ORGANIZATION_REF }} />
      <section className="bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs items={[{ name: "Blog", path: "/blog" }]} />
          <h1 className="mt-6 text-4xl sm:text-5xl">Guides to care at home</h1>
          <p className="mt-4 max-w-[60ch] text-lg">Practical advice for families looking after older parents, new mothers, children and loved ones with special needs.</p>
          {topics.length > 0 && (
            <nav aria-label="Topics" className="mt-6">
              <ul className="flex flex-wrap gap-2">
                {topics.map(({ tag, count }) => (
                  <li key={tag}>
                    <Link href={topicHref(tag)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 font-bold ring-1 ring-line hover:ring-foreground">
                      {tag} <span className="font-normal text-muted-foreground">{count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-12 sm:py-16">
        {!first ? (
          <div className="rounded-[20px] bg-surface p-8 text-center ring-1 ring-line">
            <h2 className="text-2xl">Our first guides are on the way</h2>
            <p className="mx-auto mt-3 max-w-[50ch] text-muted-foreground">
              In the meantime, our <Link href="/faq" className="font-bold text-foreground underline underline-offset-4">questions page</Link> answers what families ask most.
            </p>
          </div>
        ) : (
          <>
            <FeaturedPost post={first} />
            {rest.length > 0 && (
              <section aria-labelledby="more">
                <h2 id="more" className="text-3xl">More guides</h2>
                <div className="mt-6">
                  <PostGrid posts={rest} />
                </div>
              </section>
            )}
          </>
        )}
      </div>
      <CallToAction title="Need a hand at home?" body="Tell us what you need. It takes a few minutes, and you see every price before you pay." secondary={{ href: "/services", label: "See services" }} />
    </>
  )
}
