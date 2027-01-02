import { AppShell, type AppTab } from "@/components/portal/app-shell"
import { MenuSignOut } from "@/components/portal/menu-sign-out"
import { Refused } from "@/components/portal/refused"
import { SupportChat } from "@/components/support/support-chat"
import { requireArea } from "@/lib/auth/session"
import { unreadCount } from "@/lib/notify/feed"
import { createClient } from "@/lib/supabase/server"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("caregiver")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  const supabase = await createClient()
  const [{ data: me }, unread] = await Promise.all([supabase.from("caregivers").select("status").eq("profile_id", access.session.profile.id).maybeSingle(), unreadCount()])
  const approved = me?.status === "approved"
  // Tabs for approved caregivers only: the other pages send everyone else back home.
  let tabs: AppTab[] = [{ href: "/caregiver", label: "Home", icon: "home" }]
  if (approved) {
    const { data: offers } = await supabase.rpc("my_offers")
    const waiting = (offers ?? []).filter((o) => o.status === "sent").length
    tabs = [
      { href: "/caregiver", label: "Home", icon: "home" },
      { href: "/caregiver/offers", label: "Offers", icon: "offers", badge: waiting },
      { href: "/caregiver/today", label: "Today", icon: "today" },
      { href: "/caregiver/earnings", label: "Earnings", icon: "earnings" },
      { href: "/caregiver/availability", label: "My week", icon: "week" },
    ]
  }
  return (
    <AppShell home="/caregiver" name={access.session.profile.full_name} subtitle={approved ? "Caregiver" : "Caregiver applicant"} tabs={tabs} unread={unread} signOut={<MenuSignOut />}>
      {children}
      <SupportChat area="caregiver" />
    </AppShell>
  )
}
