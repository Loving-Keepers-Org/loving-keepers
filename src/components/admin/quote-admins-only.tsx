import { AdminNav } from "@/components/admin/admin-nav"

/** Shown to coordinators who open a quotes page: quotes are for admins only. */
export function AdminsOnly() {
  return (
    <>
      <AdminNav current="quotes" />
      <h1 className="text-3xl">Custom quotes</h1>
      <p className="mt-4 max-w-prose">Only admins can write and send quotes. If a family needs care the plans don&apos;t fit, pass it to an admin.</p>
    </>
  )
}
