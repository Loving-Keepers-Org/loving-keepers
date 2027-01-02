import type { Metadata } from "next"
import { NotificationsPage } from "@/components/notifications/bell"
import { loadFeed } from "@/lib/notify/feed"

export const metadata: Metadata = { title: "Notifications" }

// Everything the bell has shown, newest first (the layout already checked who is signed in).
export default async function Page() {
  const items = await loadFeed("caregiver", 100)
  return <NotificationsPage items={items} />
}
