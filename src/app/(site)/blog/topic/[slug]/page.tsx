import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { PostGrid } from "@/components/blog/post-card"
import { getLivePosts, getTopic, topicHref } from "@/lib/blog/data"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 300

export async function generateStaticParams() {
  const tags = new Set((await getLivePosts()).flatMap((p) => p.tags))
  return [...tags].map((t) => ({ slug: topicHref(t).split("/").pop()! }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const topic = await getTopic((await params).slug)
  if (!topic) return {}
  return pageMetadata({ title: `${topic.tag}: guides`, description: `Loving Keepers guides about ${topic.tag.toLowerCase()}, for families arranging care at home in Nigeria.`, path: topicHref(topic.tag) })
}

export default async function TopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const topic = await getTopic((await params).slug)
  if (!topic) notFound()
  return (
    <>
      <section className="bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs items={[{ name: "Blog", path: "/blog" }, { name: topic.tag, path: topicHref(topic.tag) }]} />
          <h1 className="mt-6 text-4xl sm:text-5xl">{topic.tag}</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            {topic.posts.length} {topic.posts.length === 1 ? "guide" : "guides"}
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <PostGrid posts={topic.posts} />
        <p className="mt-10">
          <Link href="/blog" className="font-bold underline underline-offset-4">All guides</Link>
        </p>
      </div>
    </>
  )
}
