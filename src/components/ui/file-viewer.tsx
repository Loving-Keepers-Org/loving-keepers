"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Download, Loader2, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react"
import { cn } from "cn"

// Opens a private document or photo inside the app, over the page, instead of in a new tab.
// The file is fetched from its short-lived link and shown from memory: pictures as they are,
// PDFs drawn page by page with PDF.js so they also work on phones (Android Chrome can't show a
// PDF inside a page by itself).

type Loaded = { kind: "image" | "pdf" | "other"; url: string; blob: Blob }

async function renderPdf(blob: Blob, into: HTMLDivElement, zoom: number, signal: { stop: boolean }) {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  const pdf = await task.promise
  into.replaceChildren()
  const width = Math.min(into.clientWidth - 16, 1000) * zoom
  const ratio = window.devicePixelRatio || 1
  for (let n = 1; n <= Math.min(pdf.numPages, 50); n++) {
    if (signal.stop) break
    const page = await pdf.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: (width / base.width) * ratio })
    const canvas = document.createElement("canvas")
    canvas.width = viewport.width
    canvas.height = viewport.height
    canvas.style.width = `${viewport.width / ratio}px`
    canvas.style.height = `${viewport.height / ratio}px`
    canvas.className = "mx-auto mb-4 block bg-white shadow-lg"
    canvas.setAttribute("aria-label", `Page ${n} of ${pdf.numPages}`)
    into.appendChild(canvas)
    await page.render({ canvas, viewport }).promise
  }
  await task.destroy()
}

function Viewer({ title, getUrl, onClose }: { title: string; getUrl: () => Promise<{ url: string | null }>; onClose: () => void }) {
  const [file, setFile] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [turn, setTurn] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const pages = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let url: string | null = null
    let gone = false
    ;(async () => {
      try {
        const link = (await getUrl()).url
        if (!link) throw new Error("no link")
        const res = await fetch(link)
        if (!res.ok) throw new Error("not found")
        const blob = await res.blob()
        if (gone) return
        url = URL.createObjectURL(blob)
        const type = blob.type || res.headers.get("content-type") || ""
        setFile({ kind: type.startsWith("image/") ? "image" : type === "application/pdf" ? "pdf" : "other", url, blob })
      } catch {
        if (!gone) setFailed(true)
      }
    })()
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [getUrl])

  useEffect(() => {
    if (file?.kind !== "pdf" || !pages.current) return
    const signal = { stop: false }
    setDrawing(true)
    renderPdf(file.blob, pages.current, zoom, signal)
      .catch(() => setFailed(true))
      .finally(() => setDrawing(false))
    return () => {
      signal.stop = true
    }
  }, [file, zoom])

  // Escape closes; the page behind doesn't scroll; focus goes back where it was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    close.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener("keydown", onKey)
      before?.focus()
    }
  }, [onClose])

  const tool = "inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40"
  const ext = file?.kind === "pdf" ? "pdf" : file?.blob.type.split("/")[1] ?? "file"

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex flex-col bg-[#11181b]">
      <div className="flex items-center gap-1 border-b border-white/10 px-3 py-2 text-white sm:px-5">
        <p className="mr-auto truncate pr-2 font-bold">{title}</p>
        {file && file.kind !== "other" && (
          <>
            <button type="button" className={tool} aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
              <ZoomOut aria-hidden className="size-5" />
            </button>
            <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" className={tool} aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              <ZoomIn aria-hidden className="size-5" />
            </button>
          </>
        )}
        {file?.kind === "image" && (
          <button type="button" className={tool} aria-label="Turn" onClick={() => setTurn((t) => (t + 90) % 360)}>
            <RotateCw aria-hidden className="size-5" />
          </button>
        )}
        {file && (
          <a href={file.url} download={`${title.replace(/[^\w-]+/g, "-").toLowerCase()}.${ext}`} className={tool} aria-label="Download">
            <Download aria-hidden className="size-5" />
          </a>
        )}
        <button ref={close} type="button" className={tool} aria-label="Close" onClick={onClose}>
          <X aria-hidden className="size-6" />
        </button>
      </div>

      <div className="relative flex-1 overflow-auto p-2 sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {failed ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-white">
            <p className="text-lg font-bold">This file could not be opened.</p>
            <p className="text-white/70">Close this and try again. The link lasts 10 minutes.</p>
          </div>
        ) : !file ? (
          <div className="flex h-full items-center justify-center text-white" role="status">
            <Loader2 aria-hidden className="size-8 animate-spin" />
            <span className="sr-only">Opening…</span>
          </div>
        ) : file.kind === "image" ? (
          <div className="flex min-h-full items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={file.url}
              alt={title}
              style={{ transform: `rotate(${turn}deg)`, width: zoom === 1 ? undefined : `${zoom * 100}%`, maxWidth: zoom === 1 ? "100%" : "none" }}
              className={cn("rounded-md object-contain shadow-2xl transition-transform", zoom === 1 && "max-h-[calc(100vh-7rem)]")}
            />
          </div>
        ) : file.kind === "pdf" ? (
          <>
            {drawing && (
              <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
                <span className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-white">
                  <Loader2 aria-hidden className="size-4 animate-spin" /> Drawing pages…
                </span>
              </div>
            )}
            <div ref={pages} className="mx-auto w-full" />
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-white">
            <p className="text-lg font-bold">This kind of file can&apos;t be shown here.</p>
            <a href={file.url} download className="rounded-full bg-white px-5 py-2.5 font-bold text-foreground">
              Download it
            </a>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** A button that opens a private file in the in-app viewer. getUrl returns a short-lived link. */
export function FileViewerButton({
  title,
  getUrl,
  children,
  className,
  disabled,
}: {
  title: string
  getUrl: () => Promise<{ url: string | null }>
  children: React.ReactNode
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const loader = useRef(getUrl)
  loader.current = getUrl
  const stableGet = useCallback(() => loader.current(), [])
  const onClose = useCallback(() => setOpen(false), [])
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={className} aria-haspopup="dialog">
        {children}
      </button>
      {open && <Viewer title={title} getUrl={stableGet} onClose={onClose} />}
    </>
  )
}
