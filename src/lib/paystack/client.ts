import "server-only"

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
