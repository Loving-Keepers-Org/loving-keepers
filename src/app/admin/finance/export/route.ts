import { requireArea } from "@/lib/auth/session"
import { buildStatement, categoryLabel, csv, ENTRY_KINDS, nairaPlain, PAID_VIA, parseRange, type Summary } from "@/lib/finance/books"
import { createClient } from "@/lib/supabase/server"

// The books as spreadsheets (CSV) for the accountant: the ledger, the income statement, manual
// entries, caregiver totals, or one caregiver's statement. Admins only; same filters as the pages.
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function file(name: string, rows: unknown[][]) {
  const body = rows.map((r) => r.map(csv).join(",")).join("\r\n")
  return new Response(`\uFEFF${body}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" },
  })
}

const failed = () => new Response("The figures could not be loaded. Try again.", { status: 500 })

export async function GET(request: Request) {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") return new Response("Admins only", { status: 403 })
  const q = Object.fromEntries(new URL(request.url).searchParams)
  const range = parseRange(q)
  const tag = range.key === "custom" ? `${range.from}-to-${range.to}` : range.key
  const db = await createClient()

  switch (q.kind) {
    case "ledger": {
      let query = db.rpc("finance_ledger", { p_from: range.from, p_to: range.to })
      if (q.category) query = query.eq("category", q.category)
      const { data, error } = await query.limit(50000)
      if (error) return failed()
      return file(`ledger-${tag}`, [
        ["Date and time (Lagos)", "Category", "Description", "Reference", "Money in (NGN)", "Money out (NGN)", "Source", "Booking"],
        ...(data ?? []).map((r) => [
          new Date(r.occurred_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos" }),
          categoryLabel(r.category),
          r.description,
          r.reference,
          r.money_in ? nairaPlain(Number(r.money_in)) : "",
          r.money_out ? nairaPlain(Number(r.money_out)) : "",
          r.source,
          r.booking_id ?? "",
        ]),
      ])
    }
    case "statement": {
      const { data, error } = await db.rpc("finance_summary", { p_from: range.from, p_to: range.to })
      if (error || !data) return failed()
      const st = buildStatement(data as unknown as Summary)
      const lines = (title: string, ls: { label: string; kobo: number }[]) => ls.map((l) => [title, l.label, nairaPlain(l.kobo)])
      return file(`income-statement-${tag}`, [
        ["Section", "Line", "Amount (NGN)"],
        ...lines("Revenue", st.revenue),
        ["Revenue", "Total revenue", nairaPlain(st.revenueTotal)],
        ...lines("Cost of care", st.costOfCare),
        ["", "Gross margin", nairaPlain(st.grossMargin)],
        ...lines("Fees", st.fees),
        ...lines("Expenses", st.expenses),
        ["Expenses", "Total expenses", nairaPlain(st.expensesTotal)],
        ["", "Net result", nairaPlain(st.net)],
        ...lines("Capital (outside the result)", st.capital),
        ["Cash", "All money in", nairaPlain(st.cashIn)],
        ["Cash", "All money out", nairaPlain(st.cashOut)],
      ])
    }
    case "entries": {
      let query = db.from("finance_entries").select("*").gte("occurred_on", range.from).lte("occurred_on", range.to)
      if (q.kind_filter && q.kind_filter in ENTRY_KINDS) query = query.eq("kind", q.kind_filter)
      if (q.voided !== "1") query = query.is("voided_at", null)
      const { data, error } = await query.order("occurred_on").limit(50000)
      if (error) return failed()
      return file(`entries-${tag}`, [
        ["Date", "Kind", "Category", "Description", "Paid to or from", "Paid via", "Reference", "Amount (NGN)", "Receipt", "Voided", "Void reason"],
        ...(data ?? []).map((r) => [
          r.occurred_on,
          ENTRY_KINDS[r.kind as keyof typeof ENTRY_KINDS]?.label ?? r.kind,
          categoryLabel(r.category),
          r.description,
          r.counterparty,
          PAID_VIA[r.paid_via as keyof typeof PAID_VIA] ?? r.paid_via,
          r.reference,
          nairaPlain(r.amount_kobo),
          r.receipt_path ? "Yes" : "No",
          r.voided_at ? r.voided_at.slice(0, 10) : "",
          r.void_reason ?? "",
        ]),
      ])
    }
    case "caregivers": {
      const { data, error } = await db.rpc("finance_caregiver_totals", { p_from: range.from, p_to: range.to })
      if (error) return failed()
      return file(`caregiver-totals-${tag}`, [
        ["Caregiver", "Bookings", "Transfers", "Last paid", "Paid (NGN)"],
        ...(data ?? []).map((r) => [r.full_name, r.bookings, r.transfers, r.last_paid_at?.slice(0, 10) ?? "", nairaPlain(Number(r.paid_kobo))]),
      ])
    }
    case "caregiver": {
      if (!q.id || !UUID.test(q.id)) return new Response("Caregiver not found", { status: 404 })
      const [cg, tx] = await Promise.all([
        db.from("caregivers").select("id, profiles(full_name)").eq("id", q.id).maybeSingle(),
        db
          .from("payout_transfers")
          .select("amount_kobo, reference, updated_at, payouts!inner(booking_id, caregiver_id)")
          .eq("status", "paid")
          .eq("payouts.caregiver_id", q.id)
          .gte("updated_at", `${range.from}T00:00:00+01:00`)
          .lte("updated_at", `${range.to}T23:59:59.999+01:00`)
          .order("updated_at")
          .limit(10000),
      ])
      if (cg.error || tx.error) return failed()
      if (!cg.data) return new Response("Caregiver not found", { status: 404 })
      const name = (cg.data.profiles as { full_name: string | null } | null)?.full_name ?? "Caregiver"
      const rows = tx.data ?? []
      const total = rows.reduce((t, r) => t + r.amount_kobo, 0)
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "caregiver"
      return file(`statement-${slug}-${tag}`, [
        ["Loving Keepers: payments to caregiver"],
        ["Caregiver", name],
        ["Period", range.label],
        [],
        ["Date paid (Lagos)", "Booking", "Transfer reference", "Amount (NGN)"],
        ...rows.map((r) => [new Date(r.updated_at).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" }), r.payouts.booking_id, r.reference, nairaPlain(r.amount_kobo)]),
        [],
        ["", "", "Total", nairaPlain(total)],
      ])
    }
    default:
      return new Response("Unknown export", { status: 400 })
  }
}
