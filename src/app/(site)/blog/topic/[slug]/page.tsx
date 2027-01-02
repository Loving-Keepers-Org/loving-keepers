import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Breadcrumbs } from "@/components/seo/breadcrumbs"
import { PostGrid } from "@/components/blog/post-card"
import { getLivePosts, getTopic, tagCounts, topicHref } from "@/lib/blog/data"
import { serviceForTags, topicIcon } from "@/lib/blog/topics"
import { primaryButton } from "@/components/site/site-header"
import { SERVICE_DETAIL, serviceHref } from "@/content/services"
import { fromLine } from "@/lib/public/from-price"
import { getPublicRates } from "@/lib/public/rates"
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
  const Icon = topicIcon(topic.tag)
  const others = tagCounts(await getLivePosts()).filter((t) => t.tag !== topic.tag)
  const code = serviceForTags([topic.tag])
  const rates = code ? await getPublicRates() : null
  const service = code ? rates?.services.find((s) => s.code === code) : undefined
  const price = code && service ? fromLine(rates, code) : null
  return (
    <>
      <section className="bg-primary text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <Breadcrumbs items={[{ name: "Blog", path: "/blog" }, { name: topic.tag, path: topicHref(topic.tag) }]} className="[&_a:hover]:text-white [&_ol]:text-white/80 [&_span]:text-white" />
          <div className="mt-6 flex items-center gap-4">
            <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Icon aria-hidden className="size-7 text-white" />
            </span>
            <div>
              <h1 className="text-4xl text-white sm:text-5xl">{topic.tag}</h1>
              <p className="mt-1 text-lg text-white/85">
                {topic.posts.length} {topic.posts.length === 1 ? "guide" : "guides"}
              </p>
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <PostGrid posts={topic.posts} />
        {code && service && (
          <div className="mt-12 flex flex-col gap-4 rounded-2xl bg-mist p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <p className="font-heading text-2xl font-extrabold">{service.name}</p>
              <p className="mt-2 max-w-[60ch] text-muted-foreground">
                {SERVICE_DETAIL[code]?.summary ?? service.description}
                {price && <> <span className="font-bold text-foreground">{price}.</span></>}
              </p>
            </div>
            <Link href={serviceHref(code)} className={`${primaryButton} shrink-0`}>
              See the service
            </Link>
          </div>
        )}
        {others.length > 0 && (
          <nav aria-labelledby="other-topics" className="mt-12">
            <h2 id="other-topics" className="text-2xl">Other topics</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {others.map((t) => {
                const I = topicIcon(t.tag)
                return (
                  <li key={t.tag}>
                    <Link href={topicHref(t.tag)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 font-bold ring-1 ring-line hover:ring-primary">
                      <I aria-hidden className="size-4 text-primary" /> {t.tag} <span className="font-normal text-muted-foreground">{t.count}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        )}
        <p className="mt-10">
          <Link href="/blog" className="font-bold underline underline-offset-4">All guides</Link>
        </p>
      </div>
    </>
  )
}
