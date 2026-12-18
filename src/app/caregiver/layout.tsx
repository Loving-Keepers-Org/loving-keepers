import { PortalShell } from "@/components/portal/portal-shell"
import { Refused } from "@/components/portal/refused"
import { SupportChat } from "@/components/support/support-chat"
import { requireArea } from "@/lib/auth/session"

// Signed-in people with the right role only; everyone else is refused before the page loads.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("caregiver")
  if (!access.allowed) return <Refused role={access.session.profile.role} reason={access.reason} />
  return (
    <PortalShell home="/caregiver" name={access.session.profile.full_name}>
      {children}
      <SupportChat area="caregiver" />
    </PortalShell>
  )
}
