import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { PortalShell } from "@/components/portal/portal-shell"
import { Refused } from "@/components/portal/refused"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("admin")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  // Help chat conversations waiting for a reply, shown next to Inbox.
  const { count: waiting } = await (await createClient())
    .from("support_conversations")
    .select("id", { count: "exact", head: true })
    .eq("status", "open")
    .eq("last_sender", "visitor")
  return (
    <PortalShell home="/admin" name={access.session.profile.full_name} nav={<AdminSidebar waiting={waiting ?? 0} />}>
      {children}
    </PortalShell>
  )
}
