import { NextResponse } from "next/server"
import { loadFeed, myArea, unreadCount } from "@/lib/notify/feed"

// The bell asks here for its count (every minute, and when the tab comes back into view) and for
// the latest items when it's opened. Private to the signed-in person; never cached.
export async function GET(req: Request) {
  const area = await myArea()
  if (!area) return NextResponse.json({ error: "Sign in" }, { status: 401 })
  const countOnly = new URL(req.url).searchParams.get("count") === "1"
  const [unread, items] = await Promise.all([unreadCount(), countOnly ? Promise.resolve(null) : loadFeed(area)])
  return NextResponse.json({ unread, items }, { headers: { "Cache-Control": "private, no-store" } })
}
