import { AppShell } from "@/components/portal/app-shell"
import { MenuSignOut } from "@/components/portal/menu-sign-out"
import { Refused } from "@/components/portal/refused"
import { SupportChat } from "@/components/support/support-chat"
import { requireArea } from "@/lib/auth/session"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("family")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  return (
    <AppShell
      home="/family"
      name={access.session.profile.full_name}
      tabs={[{ href: "/family", label: "Home", icon: "home" }]}
      action={{ href: "/family/requests/new", label: "Request care" }}
      signOut={<MenuSignOut />}
    >
      {children}
      <SupportChat area="family" />
    </AppShell>
  )
}
