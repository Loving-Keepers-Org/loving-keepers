import { LogOut } from "lucide-react"
import { signOut } from "@/app/(auth)/actions"
import { AdminChrome } from "@/components/admin/admin-sidebar"
import { Refused } from "@/components/portal/refused"
import { requireArea } from "@/lib/auth/session"
import { unreadCount } from "@/lib/notify/feed"
import { createClient } from "@/lib/supabase/server"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("admin")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  const supabase = await createClient()
  // Shown as badges in the sidebar and the bell.
  const [chats, issues, requests, unread] = await Promise.all([
    supabase.from("support_conversations").select("id", { count: "exact", head: true }).eq("status", "open").eq("last_sender", "visitor"),
    supabase.from("issues").select("id", { count: "exact", head: true }).in("status", ["open", "investigating"]),
    supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", "requested"),
    unreadCount(),
  ])
  const { full_name, role } = access.session.profile
  return (
    <AdminChrome
      name={full_name ?? ""}
      role={role === "admin" ? "Admin" : "Coordinator"}
      unread={unread}
      counts={{ inbox: chats.count ?? 0, issues: issues.count ?? 0, requests: requests.count ?? 0 }}
      signOut={
        <form action={signOut}>
          <button type="submit" aria-label="Log out" title="Log out" className="inline-flex size-11 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
            <LogOut aria-hidden className="size-5" />
          </button>
        </form>
      }
    >
      {children}
    </AdminChrome>
  )
}
