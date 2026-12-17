import { NextResponse, type NextRequest } from "next/server"
import type { EmailOtpType } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { safeNextPath } from "@/lib/auth/roles"

// Email links (confirm sign-up, reset password) and Google sign-in land here and open a session.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const next = safeNextPath(searchParams.get("next")) ?? "/dashboard"
  const supabase = await createClient()

  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type") as EmailOtpType | null

  let failed = true
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    failed = Boolean(error)
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    failed = Boolean(error)
  }

  // Google sends ?error= when someone cancels or the provider refuses.
  const reason = searchParams.get("error") ? "google" : "link"
  return NextResponse.redirect(new URL(failed ? `/log-in?reason=${reason}` : next, origin))
}
