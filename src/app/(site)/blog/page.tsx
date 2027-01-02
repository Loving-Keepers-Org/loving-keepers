import Link from "next/link"
import { CallToAction } from "@/components/site/blocks"
import { GuideHub } from "@/components/blog/guide-hub"
import { getLivePosts, tagCounts } from "@/lib/blog/data"
import { START_HERE } from "@/lib/blog/topics"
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
  const topics = tagCounts(posts)
  const start = START_HERE.flatMap((slug) => posts.filter((p) => p.slug === slug))
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Blog", name: "Loving Keepers blog", url: `${SITE_URL}/blog`, publisher: ORGANIZATION_REF }} />
      {posts.length ? (
        <GuideHub posts={posts} topics={topics} start={start} />
      ) : (
        <section className="bg-mist">
          <div className="mx-auto max-w-6xl px-5 py-14 text-center sm:py-20">
            <h1 className="text-4xl sm:text-5xl">Guides to care at home</h1>
            <p className="mx-auto mt-4 max-w-[50ch] text-lg text-muted-foreground">
              Our first guides are on the way. In the meantime, our <Link href="/faq" className="font-bold text-foreground underline underline-offset-4">questions page</Link> answers what families ask most.
            </p>
          </div>
        </section>
      )}
      <CallToAction title="Need a hand at home?" body="Tell us what you need. It takes a few minutes, and you see every price before you pay." secondary={{ href: "/services", label: "See services" }} />
    </>
  )
}
