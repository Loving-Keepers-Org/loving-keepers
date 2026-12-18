"use client"

import { openSupport, type SupportTab } from "./events"

/** Opens the help chat. Use where a page says "contact us" or "ask a coordinator". */
export function ContactButton({ children = "Message us", tab = "messages", className }: { children?: React.ReactNode; tab?: SupportTab; className?: string }) {
  return (
    <button type="button" onClick={() => openSupport(tab)} className={className}>
      {children}
    </button>
  )
}
