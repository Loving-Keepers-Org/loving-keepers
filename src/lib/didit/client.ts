import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"

// Didit identity verification: the NIN check for caregiver applicants.
// The API key stays on the server. Only the signed webhook decides a result; the page a caregiver
// returns to after Didit never does.
const BASE_URL = "https://verification.didit.me"

/** The "NIN verification" workflow in the Didit console. Configuration, not a secret. */
export const DIDIT_NIN_WORKFLOW_ID = "40789384-439d-4e65-b5b1-31e9142417ff"

/** Each Didit attempt is paid for, so an applicant gets this many before a coordinator steps in. */
export const MAX_ID_CHECK_ATTEMPTS = 3

/** Webhooks older than this (by their signed timestamp) are refused, so a captured one cannot be replayed. */
export const WEBHOOK_MAX_AGE_SECONDS = 300

export class DiditError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export function diditConfigured(): boolean {
  return Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_WEBHOOK_SECRET)
}

export type DiditSession = { sessionId: string; url: string }

/** Starts a verification session. vendorData is our caregiver id; Didit echoes it on every webhook. */
export async function createSession(input: { vendorData: string; callback: string }): Promise<DiditSession> {
  const key = process.env.DIDIT_API_KEY
  if (!key) throw new DiditError("Didit is not configured", 503)
  const res = await fetch(`${BASE_URL}/v3/session/`, {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      workflow_id: DIDIT_NIN_WORKFLOW_ID,
      vendor_data: input.vendorData,
      callback: input.callback,
      language: "en",
    }),
  })
  const body = (await res.json().catch(() => ({}))) as { session_id?: string; url?: string; detail?: string }
  if (!res.ok || !body.session_id || !body.url) {
    throw new DiditError(body.detail ?? `Didit error ${res.status}`, res.status)
  }
  return { sessionId: body.session_id, url: body.url }
}

// Didit signs X-Signature-V2 over a canonical form of the body: whole-number floats as integers,
// keys sorted at every level, then JSON.stringify. JSON.parse already reads 1.0 as 1, so in
// JavaScript only the key sort changes anything.
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
    )
  }
  return v
}

export function canonicalBody(parsed: unknown): string {
  return JSON.stringify(sortKeys(parsed))
}

export type DiditWebhook = {
  event_id?: string
  webhook_type?: string
  timestamp?: number
  session_id?: string
  status?: string
  vendor_data?: string
}

/**
 * Checks a webhook's signature and age. Returns the event, or null if it must be refused.
 * The age comes from the signed `timestamp` in the body, never the unsigned X-Timestamp header.
 */
export function verifyWebhook(raw: string, signature: string | null, nowSeconds = Date.now() / 1000): DiditWebhook | null {
  const secret = process.env.DIDIT_WEBHOOK_SECRET
  if (!secret || !signature) return null
  let parsed: DiditWebhook
  try {
    parsed = JSON.parse(raw) as DiditWebhook
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== "object") return null
  const expected = createHmac("sha256", secret).update(canonicalBody(parsed), "utf8").digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const ts = Number(parsed.timestamp)
  if (!ts || Math.abs(nowSeconds - ts) > WEBHOOK_MAX_AGE_SECONDS) return null
  return parsed
}
