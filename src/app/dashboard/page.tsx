import { redirect } from "next/navigation"
import { getSession, nextStepFor } from "@/lib/auth/session"

// One place that decides where a signed-in person belongs.
export default async function DashboardRedirect() {
  const session = await getSession()
  if (!session) redirect("/log-in")
  redirect(nextStepFor(session))
}
