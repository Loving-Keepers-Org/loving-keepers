"use client"

import { useEffect, useRef } from "react"
import type { UseFormRegisterReturn } from "react-hook-form"

// Bot protection for sign-up, log-in and password reset.
// 1. A field hidden from people and screen readers; bots that fill every field give themselves away.
// 2. Cloudflare Turnstile, when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. It runs in the background and
//    only asks a question when it is unsure. Its token goes to Supabase Auth, which checks it once
//    "Enable CAPTCHA protection" (Turnstile) is switched on in the Supabase dashboard.

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

let loading: Promise<void> | null = null
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script")
    s.src = SCRIPT
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error("Turnstile did not load"))
    document.head.appendChild(s)
  })
  return loading
}

export function BotCheck({
  trap,
  onToken,
  resetKey,
}: {
  trap: UseFormRegisterReturn
  onToken: (token: string | undefined) => void
  /** Change it after each submit: a token works once. */
  resetKey?: unknown
}) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const tokenCb = useRef(onToken)
  tokenCb.current = onToken

  useEffect(() => {
    if (!SITE_KEY || !box.current) return
    let cancelled = false
    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return
        widget.current = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          appearance: "interaction-only",
          callback: (t: string) => tokenCb.current(t),
          "expired-callback": () => tokenCb.current(undefined),
          "error-callback": () => tokenCb.current(undefined),
        })
      })
      .catch(() => tokenCb.current(undefined))
    return () => {
      cancelled = true
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (resetKey === undefined || !widget.current || !window.turnstile) return
    tokenCb.current(undefined)
    window.turnstile.reset(widget.current)
  }, [resetKey])

  return (
    <>
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Leave this empty
          <input type="text" tabIndex={-1} autoComplete="off" {...trap} />
        </label>
      </div>
      {SITE_KEY && <div ref={box} />}
    </>
  )
}
