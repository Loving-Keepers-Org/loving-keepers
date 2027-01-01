"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { uploadToSignedUrl } from "@/lib/upload"
import { shrinkImage } from "@/lib/image"
import { createDocumentUpload, documentLink, recordDocument, removeDocument } from "@/app/caregiver/actions"
import { DOCUMENT_LABEL, type DOCUMENT_TYPES } from "@/lib/validation/caregiver"

type DocType = (typeof DOCUMENT_TYPES)[number]
type Doc = { id: string; type: DocType | "reference"; status: "uploaded" | "verified" | "rejected" | "expired"; review_note: string; created_at: string }

const STATUS_TEXT: Record<Doc["status"], string> = {
  uploaded: "Waiting for our team to check",
  verified: "Checked",
  rejected: "Not accepted",
  expired: "Expired: upload a new one",
}

export function DocumentUploader({ type, hint, docs = [] }: { type: DocType; hint: string; docs?: Doc[] }) {
  const input = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const mine = docs.filter((d) => d.type === type)

  function upload(file: File) {
    setError(null)
    setDone(false)
    start(async () => {
      try {
        const blob = await shrinkImage(file, 2000)
        const contentType = blob.type || file.type
        const ticket = await createDocumentUpload({ type, contentType, size: blob.size })
        if (!ticket.ok) return setError(ticket.message)
        const uploaded = await uploadToSignedUrl("caregiver-documents", ticket.path, ticket.token, blob)
        if (!uploaded) return setError("The upload stopped. Check your connection and try again.")
        const saved = await recordDocument({ type, path: ticket.path })
        if (!saved.ok) return setError(saved.message ?? "We could not save the document.")
        setDone(true)
        router.refresh()
      } catch {
        setError("Something went wrong with the upload. Refresh the page and try again.")
      } finally {
        if (input.current) input.current.value = ""
      }
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 font-bold">
        {DOCUMENT_LABEL[type]}
        {mine.length > 0 && <CheckCircle2 aria-label="Uploaded" className="size-5 text-primary" />}
      </p>
      <p className="text-base text-muted-foreground">{hint}</p>
      <input
        ref={input}
        id={`upload-${type}`}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      {mine.length > 0 && <DocumentList docs={mine} />}
      <Button type="button" variant="outline" className="self-start" loading={pending} onClick={() => input.current?.click()}>
        <Upload aria-hidden />
        {pending ? "Uploading" : mine.length ? "Upload another" : `Upload ${DOCUMENT_LABEL[type].toLowerCase()}`}
      </Button>
      {done && !pending && (
        <p role="status" className="flex items-center gap-2 font-bold text-primary">
          <CheckCircle2 aria-hidden className="size-5" />
          Uploaded. Our team will check it.
        </p>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  )
}

export function DocumentList({ docs }: { docs: Doc[] }) {
  // Shown under each uploader, and at the end for types without one.
  const router = useRouter()
  const [busy, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  if (!docs.length) return <p className="text-muted-foreground">No documents uploaded yet.</p>

  return (
    <div className="flex flex-col gap-3">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <ul className="flex flex-col gap-2">
        {docs.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-mist px-3 py-2">
            <span className="flex flex-col">
              <span className="font-bold">{DOCUMENT_LABEL[d.type]}</span>
              <span className="text-base text-muted-foreground">
                {STATUS_TEXT[d.status]}
                {d.review_note && ` · ${d.review_note}`}
              </span>
            </span>
            <span className="flex gap-4">
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() =>
                  start(async () => {
                    const { url } = await documentLink(d.id)
                    if (url) window.open(url, "_blank", "noopener")
                    else setError("We could not open that document.")
                  })
                }
              >
                View
              </Button>
              {d.status === "uploaded" && (
                <Button
                  type="button"
                  variant="link"
                  disabled={busy}
                  onClick={() =>
                    start(async () => {
                      const res = await removeDocument(d.id)
                      if (!res.ok) setError(res.message ?? "We could not remove it.")
                      router.refresh()
                    })
                  }
                >
                  Remove
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
