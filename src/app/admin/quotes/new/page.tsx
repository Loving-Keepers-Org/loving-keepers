import type { Metadata } from "next"
import Link from "next/link"
import { AdminNav } from "@/components/admin/admin-nav"
import { AdminsOnly } from "@/components/admin/quote-admins-only"
import { QuoteForm } from "@/components/admin/quote-controls"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import type { QuoteInput } from "@/lib/validation/quote"
import { quoteFormData } from "../data"

export const metadata: Metadata = { title: "Write a quote | Loving Keepers admin" }

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<{ conversation?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <AdminsOnly />
  const { conversation } = await searchParams
  const supabase = await createClient()

  // Started from an inbox conversation: fill in who it is for.
  let from: { id: string; name: string; email: string } | null = null
  if (conversation && /^[0-9a-f-]{36}$/i.test(conversation)) {
    const { data } = await supabase
      .from("support_conversations")
      .select("id, guest_name, guest_email, person:profiles!support_conversations_profile_id_fkey(full_name, email)")
      .eq("id", conversation)
      .maybeSingle()
    if (data) from = { id: data.id, name: data.person?.full_name || data.guest_name || "", email: data.person?.email || data.guest_email || "" }
  }
  const { services, familyFeeBps } = await quoteFormData()

  const initial: QuoteInput = {
    email: from?.email ?? "",
    fullName: from?.name ?? "",
    serviceCode: "",
    title: "",
    description: "",
    startDate: "",
    endDate: "",
    startTime: "09:00",
    hoursPerDay: "12",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    price: "",
    commissionPercent: "20",
    expiresOn: "",
    staffNote: "",
    conversationId: from?.id ?? null,
  }

  return (
    <>
      <AdminNav current="quotes" />
      <Link href={from ? `/admin/inbox/${from.id}` : "/admin/quotes"} className="inline-flex min-h-11 items-center underline underline-offset-4">
        {from ? "Back to the conversation" : "Back to quotes"}
      </Link>
      <h1 className="mt-2 text-3xl">Write a quote</h1>
      <p className="mt-2 mb-6 max-w-prose">
        Save it as a draft first. Nothing is sent until you press Send on the next page.
      </p>
      <QuoteForm id={null} initial={initial} services={services} familyFeeBps={familyFeeBps} />
    </>
  )
}
