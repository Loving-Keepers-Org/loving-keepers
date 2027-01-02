"use client"

import Link from "next/link"
import { useState } from "react"
import { cn } from "cn"
import { STAGE_LABEL } from "@/lib/admin/pipeline"
import { QUEUE_FILTERS, type QueueFilter, type QueueRow } from "@/lib/admin/review-queue"

function daysAgo(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  return d <= 0 ? "today" : d === 1 ? "1 day" : `${d} days`
}

function Ring({ done, total }: { done: number; total: number }) {
  const full = 2 * Math.PI * 15
  return (
    <svg viewBox="0 0 36 36" className="size-10 shrink-0 -rotate-90" aria-hidden>
      <circle cx="18" cy="18" r="15" fill="none" className="stroke-mist" strokeWidth="4" />
      <circle cx="18" cy="18" r="15" fill="none" className="stroke-primary" strokeWidth="4" strokeDasharray={`${(done / total) * full} ${full}`} strokeLinecap="round" />
    </svg>
  )
}

/** The list of applicants on the left of the review screen. */
export function ReviewQueue({ filter, rows: all, counts, currentId }: { filter: QueueFilter; rows: QueueRow[]; counts: Record<QueueFilter, number>; currentId?: string }) {
  const [find, setFind] = useState("")
  const term = find.trim().toLowerCase()
  const rows = term ? all.filter((r) => `${r.name} ${r.area ?? ""}`.toLowerCase().includes(term)) : all
  return (
    <div className="flex min-h-0 flex-col">
      <nav aria-label="Lists" className="border-b border-line p-3">
        <ul className="flex flex-wrap gap-1.5">
          {QUEUE_FILTERS.map((f) => (
            <li key={f.key}>
              <Link
                href={`/admin/caregivers?show=${f.key}`}
                aria-current={f.key === filter ? "page" : undefined}
                className={cn("inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-bold", f.key === filter ? "bg-primary text-primary-foreground" : "bg-mist text-foreground hover:bg-line")}
              >
                {f.label} <span className="font-normal opacity-80">{counts[f.key]}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-2 px-1 text-sm text-muted-foreground">{filter === "waiting" ? "Oldest first" : filter === "draft" ? "Started an application but haven't sent it" : "Most recent first"}</p>
        {all.length > 6 && (
          <div className="mt-2">
            <label htmlFor="queue-find" className="sr-only">Find by name or area</label>
            <input id="queue-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find by name or area" className="min-h-10 w-full rounded-full border border-line bg-card px-4 text-base focus-visible:outline-3 focus-visible:outline-ring" />
          </div>
        )}
        {all.length < counts[filter] && <p className="mt-2 px-1 text-sm text-muted-foreground">Showing the first {all.length} of {counts[filter]}.</p>}
      </nav>
      {!rows.length ? (
        <p className="p-5 text-muted-foreground">{term ? "Nobody matches." : "Nobody here right now."}</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => {
            const ready = r.done !== null && r.done === r.total
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/caregivers/${r.id}`}
                  aria-current={r.id === currentId ? "page" : undefined}
                  className={cn("flex items-center gap-3 border-b border-line px-4 py-3 hover:bg-mist/60 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring", r.id === currentId && "bg-primary/10 hover:bg-primary/10")}
                >
                  {r.done !== null && <Ring done={r.done} total={r.total} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{r.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {r.area ?? "No area"} · {filter === "waiting" ? `${daysAgo(r.since)} waiting` : filter === "draft" ? `started ${daysAgo(r.since)} ago` : STAGE_LABEL[r.status]}
                    </span>
                  </span>
                  {ready ? (
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm font-bold text-primary-foreground">Ready</span>
                  ) : (
                    r.done !== null && <span className="text-sm tabular-nums text-muted-foreground">{r.done}/{r.total}</span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
