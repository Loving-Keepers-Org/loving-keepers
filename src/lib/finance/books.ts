import { z } from "zod"

// The vocabulary of the books, and the pure sums behind the finance pages. Amounts are kobo.
// Figures are on a cash basis (when money moved), in Lagos time; see the finance migration.

export const ENTRY_KINDS = {
  expense: { label: "Expense", hint: "Money the business spent" },
  income: { label: "Other income", hint: "Money in that isn't a booking or placement fee" },
  capital_in: { label: "Capital in", hint: "Owner investment or a loan received. Not income" },
  capital_out: { label: "Capital out", hint: "Owner drawings or a loan repayment. Not an expense" },
} as const
export type EntryKind = keyof typeof ENTRY_KINDS

export const ENTRY_CATEGORIES: Record<EntryKind, Record<string, string>> = {
  expense: {
    salaries: "Staff salaries",
    contractors: "Contractors and freelancers",
    rent: "Rent and office",
    marketing: "Marketing and advertising",
    software: "Software and subscriptions",
    transport: "Transport and fuel",
    training: "Training and certification",
    insurance: "Insurance",
    checks: "Background checks and verification",
    bank_charges: "Bank charges",
    transfer_fees: "Paystack transfer fees",
    taxes: "Taxes and levies",
    professional: "Legal and professional fees",
    equipment: "Equipment",
    utilities: "Utilities, phone and internet",
    other_expense: "Other expenses",
  },
  income: { interest: "Interest", grant: "Grants", other_income: "Other income" },
  capital_in: { owner_investment: "Owner investment", loan_received: "Loan received" },
  capital_out: { owner_drawings: "Owner drawings", loan_repayment: "Loan repayment" },
}

/** Categories the app records by itself, from payments, refunds and transfers. */
export const SYSTEM_CATEGORIES: Record<string, string> = {
  family_payment: "Booking payments",
  placement_fee: "Placement fees",
  paystack_fee: "Paystack fees",
  refund: "Refunds to families",
  caregiver_payout: "Caregiver payouts",
}

export const PAID_VIA = { bank: "Bank transfer", cash: "Cash", card: "Card", paystack: "Paystack balance", other: "Other" } as const

export function categoryLabel(key: string): string {
  if (SYSTEM_CATEGORIES[key]) return SYSTEM_CATEGORIES[key]
  for (const kind of Object.values(ENTRY_CATEGORIES)) if (kind[key]) return kind[key]
  return key
}

export const CAPITAL = new Set(["owner_investment", "loan_received", "owner_drawings", "loan_repayment"])
const INCOME = new Set(Object.keys(ENTRY_CATEGORIES.income))
const EXPENSE = new Set(Object.keys(ENTRY_CATEGORIES.expense))

export type Summary = {
  from: string
  to: string
  categories: Record<string, { in: number; out: number; n: number }>
  our_share: number
  by_service: { name: string; n: number; paid: number; ours: number }[]
  by_city: { name: string; n: number; paid: number; ours: number }[]
  owed_to_caregivers: number
  held_for_care: number
}

export type Line = { key: string; label: string; kobo: number; n?: number }
export type Statement = {
  revenue: Line[]
  revenueTotal: number
  costOfCare: Line[]
  grossMargin: number
  fees: Line[]
  expenses: Line[]
  expensesTotal: number
  net: number
  capital: Line[]
  cashIn: number
  cashOut: number
}

/**
 * The income statement for a range, cash basis:
 * revenue (booking payments, placement fees, other income)
 * − cost of care (caregiver payouts, refunds) = gross margin
 * − Paystack fees − expenses = net result. Capital moves cash but sits outside the result.
 */
export function buildStatement(s: Summary): Statement {
  const c = (k: string) => s.categories[k] ?? { in: 0, out: 0, n: 0 }
  const line = (key: string, kobo: number): Line => ({ key, label: categoryLabel(key), kobo, n: c(key).n })
  const revenue = [line("family_payment", c("family_payment").in), line("placement_fee", c("placement_fee").in)]
  for (const k of INCOME) if (c(k).in) revenue.push(line(k, c(k).in))
  const costOfCare = [line("caregiver_payout", c("caregiver_payout").out), line("refund", c("refund").out)]
  const fees = [line("paystack_fee", c("paystack_fee").out)]
  const expenses = [...EXPENSE].filter((k) => c(k).out).map((k) => line(k, c(k).out)).sort((a, b) => b.kobo - a.kobo)
  const capital = [...CAPITAL].filter((k) => c(k).in || c(k).out).map((k) => line(k, c(k).in - c(k).out))
  const sum = (ls: Line[]) => ls.reduce((t, l) => t + l.kobo, 0)
  const revenueTotal = sum(revenue)
  const grossMargin = revenueTotal - sum(costOfCare)
  const expensesTotal = sum(expenses)
  const net = grossMargin - sum(fees) - expensesTotal
  const cashIn = Object.values(s.categories).reduce((t, v) => t + v.in, 0)
  const cashOut = Object.values(s.categories).reduce((t, v) => t + v.out, 0)
  return { revenue, revenueTotal, costOfCare, grossMargin, fees, expenses, expensesTotal, net, capital, cashIn, cashOut }
}

// ---------------------------------------------------------------------------
// Periods: a month (2027-01), the year to date, or a custom range
// ---------------------------------------------------------------------------
export type Range = { key: string; from: string; to: string; label: string; month: string | null }

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const DATE = /^\d{4}-\d{2}-\d{2}$/
const pad = (n: number) => String(n).padStart(2, "0")
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now)
}

export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`

export function monthRange(ym: string): Range {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7))
  return { key: ym, from: `${ym}-01`, to: `${ym}-${pad(lastDay(y, m))}`, label: monthLabel(ym), month: ym }
}

/** Reads ?period=2027-01 | ytd | custom (&from=&to=). Defaults to this month. */
export function parseRange(q: { period?: string; from?: string; to?: string }, now = new Date()): Range {
  const today = lagosToday(now)
  const thisMonth = today.slice(0, 7)
  if (q.period === "ytd") return { key: "ytd", from: `${today.slice(0, 4)}-01-01`, to: today, label: `${today.slice(0, 4)} so far`, month: null }
  if (q.period === "custom" && q.from && q.to && DATE.test(q.from) && DATE.test(q.to) && q.from <= q.to && q.from >= "2026-01-01") {
    return { key: "custom", from: q.from, to: q.to, label: `${q.from} to ${q.to}`, month: null }
  }
  if (q.period && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.period) && q.period >= "2026-01" && q.period <= thisMonth) return monthRange(q.period)
  return monthRange(thisMonth)
}

/** The last n months, newest first, as 2027-01 keys. */
export function recentMonths(n: number, now = new Date()): string[] {
  const today = lagosToday(now)
  let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7))
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${pad(m)}`)
    m--
    if (m === 0) { m = 12; y-- }
  }
  return out
}

// ---------------------------------------------------------------------------
// The form for a manual entry
// ---------------------------------------------------------------------------
export const RECEIPT_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

export const entrySchema = z
  .object({
    kind: z.enum(["expense", "income", "capital_in", "capital_out"]),
    category: z.string(),
    occurred_on: z.string().regex(DATE, "Choose the date"),
    description: z.string().trim().min(2, "Say what it was for").max(300),
    counterparty: z.string().trim().max(120).default(""),
    amount: z.string().trim().min(1, "Enter the amount"),
    paid_via: z.enum(["bank", "cash", "card", "paystack", "other"]),
    reference: z.string().trim().max(120).default(""),
    receipt_path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/).nullable().default(null),
  })
  .refine((v) => v.category in ENTRY_CATEGORIES[v.kind], { path: ["category"], message: "Choose a category" })

export type EntryInput = z.input<typeof entrySchema>

/** CSV cell: quotes when needed, and guards against spreadsheet formulas. */
export function csv(v: unknown): string {
  let s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const nairaPlain = (kobo: number) => (kobo / 100).toFixed(2)
