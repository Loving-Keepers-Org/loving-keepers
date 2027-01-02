import { AppShell } from "@/components/portal/app-shell"
import { MenuSignOut } from "@/components/portal/menu-sign-out"
import { Refused } from "@/components/portal/refused"
import { SupportChat } from "@/components/support/support-chat"
import { requireArea } from "@/lib/auth/session"
import { NEEDS_YOU, getCare } from "@/lib/family/care"
import { unreadCount } from "@/lib/notify/feed"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("family")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  const [{ rows, quotes }, unread] = await Promise.all([getCare(), unreadCount()])
  const waiting = rows.filter((r) => NEEDS_YOU.includes(r.stage)).length + quotes.length
  return (
    <AppShell
      home="/account"
      name={access.session.profile.full_name}
      subtitle="Customer account"
      unread={unread}
      tabs={[
        { href: "/account", label: "Home", icon: "home" },
        { href: "/account/bookings", label: "Bookings", icon: "bookings", badge: waiting, also: ["/account/requests", "/account/quotes"] },
        { href: "/account/people", label: "People", icon: "people" },
        { href: "/account/payments", label: "Payments", icon: "payments" },
        { href: "/account/settings", label: "Account", icon: "account" },
      ]}
      action={{ href: "/account/requests/new", label: "Request care" }}
      menu={[
        { href: "/account/settings", label: "Account settings" },
        { href: "/account/payments", label: "Payments and receipts" },
      ]}
      signOut={<MenuSignOut />}
    >
      {children}
      <SupportChat area="family" />
    </AppShell>
  )
}
