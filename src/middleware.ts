import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { LAST_SEEN_COOKIE, SESSION_INACTIVITY_DAYS, SIGNED_IN_PATHS } from "@/lib/auth/config"

const INACTIVITY_MS = SESSION_INACTIVITY_DAYS * 24 * 60 * 60 * 1000

// Refreshes the Supabase session cookie, ends sessions after 30 days without a visit,
// and sends signed-out visitors to log in. Role checks live in each area's layout.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const needsSignIn = SIGNED_IN_PATHS.some((p) => path === p || path.startsWith(`${p}/`))

  if (user) {
    const lastSeen = Number(request.cookies.get(LAST_SEEN_COOKIE)?.value)
    if (lastSeen && Date.now() - lastSeen > INACTIVITY_MS) {
      await supabase.auth.signOut({ scope: "local" })
      const url = request.nextUrl.clone()
      url.pathname = "/log-in"
      url.search = "?reason=inactive"
      const redirect = NextResponse.redirect(url)
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
      redirect.cookies.delete(LAST_SEEN_COOKIE)
      return redirect
    }
    response.cookies.set(LAST_SEEN_COOKIE, String(Date.now()), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 400 * 24 * 60 * 60,
    })
  } else if (needsSignIn) {
    const url = request.nextUrl.clone()
    url.pathname = "/log-in"
    url.search = `?next=${encodeURIComponent(path)}`
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  // Skip static files and API routes (webhooks and hooks authenticate themselves).
  // Static files (fonts, logos, icons, social images) skip the session check.
  matcher: ["/((?!_next/static|_next/image|fonts/|brand/|api/|.*\\.(?:ico|png|svg|webmanifest|txt|xml)$).*)"],
}
