"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Paperclip, X } from "lucide-react"
import { cn } from "cn"
import { createReceiptUpload, saveEntry, voidEntry } from "@/app/admin/finance/actions"
import { ENTRY_CATEGORIES, ENTRY_KINDS, PAID_VIA, RECEIPT_TYPES, type EntryKind } from "@/lib/finance/books"
import { uploadToSignedUrl } from "@/lib/upload"

export type EntryDraft = {
  id?: string
  kind: EntryKind
  category: string
  occurred_on: string
  description: string
  counterparty: string
  amount: string
  paid_via: keyof typeof PAID_VIA
  reference: string
  receipt_path: string | null
}

const field = "min-h-11 w-full rounded-lg border border-line bg-surface px-3 aria-invalid:border-destructive"

/** Records an expense, other income or capital, with an optional receipt. Also edits an entry. */
export function EntryForm({ initial, today, onDone }: { initial?: EntryDraft; today: string; onDone?: () => void }) {
  const router = useRouter()
  const blank: EntryDraft = { kind: "expense", category: "", occurred_on: today, description: "", counterparty: "", amount: "", paid_via: "bank", reference: "", receipt_path: null }
  const [v, setV] = useState<EntryDraft>(initial ?? blank)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [fileName, setFileName] = useState<string | null>(initial?.receipt_path ? "Receipt attached" : null)
  const [pending, start] = useTransition()
  const file = useRef<HTMLInputElement>(null)
  const set = <K extends keyof EntryDraft>(k: K, val: EntryDraft[K]) => setV((x) => ({ ...x, [k]: val }))
  const editing = !!initial?.id

  async function attach(f: File | undefined) {
    if (!f) return
    setMsg(null)
    if (!RECEIPT_TYPES[f.type]) return setMsg("Use a PDF, JPG, PNG or WebP file.")
    setUploading(true)
    const link = await createReceiptUpload({ contentType: f.type, size: f.size })
    const ok = link.ok && (await uploadToSignedUrl("finance-receipts", link.path, link.token, f))
    setUploading(false)
    if (!link.ok) return setMsg(link.message)
    if (!ok) return setMsg("The receipt could not be uploaded. Try again.")
    set("receipt_path", link.path)
    setFileName(f.name)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      setMsg(null)
      setSaved(false)
      const r = await saveEntry(v)
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {})
        setMsg(r.message ?? "The entry could not be saved.")
        return
      }
      setErrors({})
      setSaved(true)
      if (!editing) {
        setV({ ...blank, kind: v.kind, occurred_on: v.occurred_on, paid_via: v.paid_via })
        setFileName(null)
        if (file.current) file.current.value = ""
      }
      router.refresh()
      onDone?.()
    })
  }

  const err = (k: string) => (errors[k] ? <p id={`e-${k}`} className="text-sm font-bold text-destructive">{errors[k]}</p> : null)
  const a11y = (k: string) => ({ "aria-invalid": !!errors[k] || undefined, "aria-describedby": errors[k] ? `e-${k}` : undefined })

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {!editing && (
        <fieldset>
          <legend className="font-bold">What is it?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-4">
            {(Object.keys(ENTRY_KINDS) as EntryKind[]).map((k) => (
              <label key={k} className={cn("flex cursor-pointer flex-col rounded-xl p-3 ring-1", v.kind === k ? "bg-accent/10 ring-2 ring-accent" : "bg-surface ring-line hover:bg-mist")}>
                <input type="radio" name="kind" value={k} checked={v.kind === k} onChange={() => setV((x) => ({ ...x, kind: k, category: "" }))} className="sr-only" />
                <span className="font-bold">{ENTRY_KINDS[k].label}</span>
                <span className="text-sm text-muted-foreground">{ENTRY_KINDS[k].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="font-bold">Category</span>
          <select value={v.category} onChange={(e) => set("category", e.target.value)} className={field} {...a11y("category")}>
            <option value="">Choose…</option>
            {Object.entries(ENTRY_CATEGORIES[v.kind]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {err("category")}
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Date</span>
          <input type="date" value={v.occurred_on} max={today} min="2026-01-01" onChange={(e) => set("occurred_on", e.target.value)} className={field} {...a11y("occurred_on")} />
          {err("occurred_on")}
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Amount (₦)</span>
          <input inputMode="decimal" value={v.amount} onChange={(e) => set("amount", e.target.value)} placeholder="25,000" className={cn(field, "tabular-nums")} {...a11y("amount")} />
          {err("amount")}
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Paid {v.kind === "income" || v.kind === "capital_in" ? "into" : "from"}</span>
          <select value={v.paid_via} onChange={(e) => set("paid_via", e.target.value as EntryDraft["paid_via"])} className={field}>
            {Object.entries(PAID_VIA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="font-bold">Description</span>
          <input value={v.description} maxLength={300} onChange={(e) => set("description", e.target.value)} placeholder="For example: Instagram ads for Lekki, January" className={field} {...a11y("description")} />
          {err("description")}
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-bold">{v.kind === "expense" || v.kind === "capital_out" ? "Paid to" : "From"} <span className="font-normal text-muted-foreground">(optional)</span></span>
          <input value={v.counterparty} maxLength={120} onChange={(e) => set("counterparty", e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Reference <span className="font-normal text-muted-foreground">(optional)</span></span>
          <input value={v.reference} maxLength={120} onChange={(e) => set("reference", e.target.value)} placeholder="Invoice or transfer number" className={field} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={file} id="receipt" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => attach(e.target.files?.[0])} />
        <label htmlFor="receipt" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-4 font-bold hover:bg-mist">
          <Paperclip aria-hidden className="size-4" /> {uploading ? "Uploading…" : fileName ? "Replace receipt" : "Attach receipt"}
        </label>
        {fileName && (
          <span className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1 text-sm">
            {fileName}
            {!editing && <button type="button" aria-label="Remove the receipt" onClick={() => { set("receipt_path", null); setFileName(null) }} className="rounded-full p-0.5 hover:bg-line"><X className="size-4" /></button>}
          </span>
        )}
      </div>
      {msg && <p role="alert" className="font-bold text-destructive">{msg}</p>}
      {saved && <p role="status" className="font-bold text-accent">Saved.</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={pending || uploading} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-bold text-primary-foreground disabled:opacity-50">
          {pending ? "Saving…" : editing ? "Save changes" : "Record it"}
        </button>
      </div>
    </form>
  )
}

/** Voids an entry, with a reason. Voided entries stay visible but count for nothing. */
export function VoidEntry({ id }: { id: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="min-h-11 font-bold text-destructive underline-offset-4 hover:underline">Void</button>
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={`void-${id}`} className="sr-only">Why void it?</label>
      <input id={`void-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why void it?" maxLength={300} className="min-h-10 rounded-lg border border-line bg-surface px-3" />
      <button type="button" disabled={pending || reason.trim().length < 5} onClick={() => start(async () => { const r = await voidEntry({ id, reason }); if (!r.ok) setMsg(r.message ?? "Try again."); else router.refresh() })} className="inline-flex min-h-10 items-center rounded-lg bg-destructive px-3 font-bold text-white disabled:opacity-50">Void</button>
      <button type="button" onClick={() => setOpen(false)} className="min-h-10 px-2 text-muted-foreground">Cancel</button>
      {msg && <p role="alert" className="w-full text-sm font-bold text-destructive">{msg}</p>}
    </div>
  )
}
