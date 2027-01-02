import { Suspense } from "react"
import { FinanceTabs } from "@/components/admin/finance/tabs"
import { requireArea } from "@/lib/auth/session"

// The books are for admins only; coordinators see a short note instead.
export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") {
    return (
      <>
        <h1 className="text-3xl">Finance</h1>
        <p className="mt-4">Only admins can see the books.</p>
      </>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl">Finance</h1>
        <p className="text-muted-foreground">Cash basis, Lagos time</p>
      </div>
      <div className="mt-4">
        <Suspense>
          <FinanceTabs />
        </Suspense>
      </div>
      <div className="mt-6">{children}</div>
    </>
  )
}
