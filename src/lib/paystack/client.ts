import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"

// Minimal Paystack API client. Test keys (sk_test_…) until 27 December; amounts are always kobo.
const BASE_URL = "https://api.paystack.co"

export class PaystackError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export function paystackConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY)
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY
  if (!key) throw new PaystackError("Paystack is not configured", 503)
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers },
  })
  const body = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T }
  if (!res.ok || !body.status) throw new PaystackError(body.message ?? `Paystack error ${res.status}`, res.status)
  return body.data as T
}

export type Bank = { name: string; code: string }

/** Nigerian banks that can receive payouts (NUBAN), cached for a day. */
export async function listBanks(): Promise<Bank[]> {
  const banks = await call<{ name: string; code: string; active: boolean; is_deleted?: boolean }[]>(
    "/bank?country=nigeria&currency=NGN&type=nuban&perPage=200",
    { next: { revalidate: 86400 } } as RequestInit,
  )
  return banks
    .filter((b) => b.active && !b.is_deleted)
    .map(({ name, code }) => ({ name, code }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Asks the bank for the account holder's name: the "account check" in the PRD. */
export async function resolveAccount(accountNumber: string, bankCode: string): Promise<{ accountName: string }> {
  const data = await call<{ account_name: string }>(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
  )
  return { accountName: data.account_name }
}

/**
 * Creates the caregiver's subaccount, which receives their net share of each payment.
 * The commission split is set per transaction at checkout; percentage_charge is only Paystack's default.
 */
export async function createSubaccount(input: {
  businessName: string
  bankCode: string
  accountNumber: string
  defaultCommissionPercent: number
  email?: string | null
  caregiverId: string
}): Promise<{ subaccountCode: string }> {
  const data = await call<{ subaccount_code: string }>("/subaccount", {
    method: "POST",
    body: JSON.stringify({
      business_name: input.businessName,
      settlement_bank: input.bankCode,
      account_number: input.accountNumber,
      percentage_charge: input.defaultCommissionPercent,
      primary_contact_email: input.email ?? undefined,
      description: `Loving Keepers caregiver ${input.caregiverId}`,
      metadata: JSON.stringify({ caregiver_id: input.caregiverId }),
    }),
  })
  return { subaccountCode: data.subaccount_code }
}

// ---------------------------------------------------------------------------
// Payments (build step 7)
// ---------------------------------------------------------------------------
/** Paystack signs each webhook with HMAC SHA-512 of the raw body, keyed with the secret key. */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret = process.env.PAYSTACK_SECRET_KEY): boolean {
  if (!signature || !secret) return false
  const expected = createHmac("sha512", secret).update(rawBody, "utf8").digest("hex")
  const a = Buffer.from(expected, "utf8")
  const b = Buffer.from(signature, "utf8")
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Starts a payment on Paystack's page. Split: the subaccount receives everything except transaction_charge. */
export async function initializeTransaction(input: {
  email: string
  amountKobo: number
  reference: string
  callbackUrl: string
  subaccount?: string | null
  transactionChargeKobo?: number
  metadata?: Record<string, unknown>
}): Promise<{ authorizationUrl: string; reference: string }> {
  const data = await call<{ authorization_url: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: ["card", "bank", "bank_transfer", "ussd"],
      metadata: input.metadata,
      ...(input.subaccount
        ? { subaccount: input.subaccount, transaction_charge: input.transactionChargeKobo, bearer: "account" }
        : {}),
    }),
  })
  return { authorizationUrl: data.authorization_url, reference: data.reference }
}

export type VerifiedTransaction = {
  status: string
  reference: string
  amountKobo: number
  currency: string
  channel: string | null
  cardCountry: string | null
  paidAt: string | null
  raw: unknown
}

/** Asks Paystack for the transaction's real status and amount. */
export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  const data = await call<{
    status: string
    reference: string
    amount: number
    currency: string
    channel?: string
    paid_at?: string | null
    authorization?: { country_code?: string | null } | null
  }>(`/transaction/verify/${encodeURIComponent(reference)}`)
  return {
    status: data.status,
    reference: data.reference,
    amountKobo: Number(data.amount),
    currency: data.currency,
    channel: data.channel ?? null,
    cardCountry: data.authorization?.country_code ?? null,
    paidAt: data.paid_at ?? null,
    raw: data,
  }
}

export async function createRefund(reference: string, amountKobo: number): Promise<{ refundId: string }> {
  const data = await call<{ id: number | string }>("/refund", {
    method: "POST",
    body: JSON.stringify({ transaction: reference, amount: amountKobo }),
  })
  return { refundId: String(data.id) }
}

/** Successful transactions between two times, every page. */
export async function listSuccessfulTransactions(from: Date, to: Date): Promise<{ reference: string; amount_kobo: number; currency: string }[]> {
  const out: { reference: string; amount_kobo: number; currency: string }[] = []
  for (let page = 1; page <= 50; page++) {
    const q = new URLSearchParams({ status: "success", from: from.toISOString(), to: to.toISOString(), perPage: "100", page: String(page) })
    const rows = await call<{ reference: string; amount: number; currency: string }[]>(`/transaction?${q}`)
    out.push(...rows.map((r) => ({ reference: r.reference, amount_kobo: Number(r.amount), currency: r.currency })))
    if (rows.length < 100) break
  }
  return out
}

/**
 * A transfer recipient for the caregiver's bank account: where Loving Keepers sends their pay from
 * its Paystack balance (payment mode hold_and_release).
 */
export async function createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string; caregiverId: string }): Promise<{ recipientCode: string }> {
  const data = await call<{ recipient_code: string }>("/transferrecipient", {
    method: "POST",
    body: JSON.stringify({
      type: "nuban",
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: "NGN",
      metadata: { caregiver_id: input.caregiverId },
    }),
  })
  return { recipientCode: data.recipient_code }
}

export type TransferResult = { status: string; transferCode: string | null; reason: string | null }

/** Sends a payout from the Loving Keepers balance. The reference makes a retry safe: Paystack refuses a second transfer with it. */
export async function initiateTransfer(input: { amountKobo: number; recipientCode: string; reference: string; reason: string }): Promise<TransferResult> {
  const data = await call<{ status: string; transfer_code?: string }>("/transfer", {
    method: "POST",
    body: JSON.stringify({
      source: "balance",
      amount: input.amountKobo,
      recipient: input.recipientCode,
      reference: input.reference,
      reason: input.reason,
      currency: "NGN",
    }),
  })
  return { status: data.status, transferCode: data.transfer_code ?? null, reason: null }
}

/** Where a transfer stands, by our reference; null when Paystack has no transfer with it. */
export async function verifyTransfer(reference: string): Promise<TransferResult | null> {
  try {
    const data = await call<{ status: string; transfer_code?: string; reason?: string; failures?: unknown }>(`/transfer/verify/${encodeURIComponent(reference)}`)
    return { status: data.status, transferCode: data.transfer_code ?? null, reason: typeof data.reason === "string" ? data.reason : null }
  } catch (e) {
    if (e instanceof PaystackError && e.status === 404) return null
    throw e
  }
}
