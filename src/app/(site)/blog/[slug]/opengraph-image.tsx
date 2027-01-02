import { getLivePost } from "@/lib/blog/data"
import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/site/og-image"

export const alt = "A Loving Keepers guide"
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getLivePost((await params).slug)
  return ogImage({ title: post?.title ?? "Loving Keepers blog", line: post?.excerpt || "Guides to care at home in Nigeria." })
}
