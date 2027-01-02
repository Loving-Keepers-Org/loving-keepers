"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { ArrowLeft, Check, CircleAlert, Eye, ImagePlus, Loader2, Trash2, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { DatePicker, TimePicker } from "@/components/ui/pickers"
import { RichEditor, uploadBlogImage } from "@/components/admin/blog/rich-editor"
import { deletePost, savePost, setStatus, type SaveInput } from "@/app/admin/blog/actions"
import { readingMinutes, slugify, wordCount, type Doc } from "@/lib/blog/content"
import { blogImageUrl } from "@/lib/blog/images"
import { lagosDateTime } from "@/lib/dates"

export type EditablePost = {
  id: string
  title: string
  slug: string
  excerpt: string
  content: Doc
  coverPath: string | null
  coverAlt: string
  tags: string[]
  seoTitle: string
  seoDescription: string
  status: "draft" | "published"
  publishedAt: string | null
  updatedAt: string
}

type Fields = Omit<EditablePost, "id" | "status" | "publishedAt" | "updatedAt">
type SaveState = { kind: "saved"; at: string } | { kind: "dirty" } | { kind: "saving" } | { kind: "error"; message: string }

const SITE = "lovingkeepers.com"
const inputClass =
  "min-h-11 w-full rounded-lg border border-input bg-surface px-3 text-base text-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive"

function Counter({ value, max, ideal }: { value: string; max: number; ideal?: [number, number] }) {
  const n = value.length
  const tone = n > max ? "text-destructive" : ideal && (n < ideal[0] || n > ideal[1]) ? "text-muted-foreground" : "text-primary"
  return <span className={cn("text-sm tabular-nums", tone)}>{n}/{max}</span>
}

function Panel({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-xl bg-surface p-4 ring-1 ring-line">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function lagosParts(iso: string | null) {
  const d = new Date((iso ? new Date(iso).getTime() : Date.now() + 24 * 3600_000) + 3600_000) // Lagos is UTC+1
  const date = d.toISOString().slice(0, 10)
  const time = iso ? d.toISOString().slice(11, 16) : "08:00"
  return { date, time }
}

export function PostEditor({ post, allTags }: { post: EditablePost; allTags: string[] }) {
  const [fields, setFields] = useState<Fields>({
    title: post.title,
    slug: post.slug.startsWith("draft-") ? "" : post.slug,
    excerpt: post.excerpt,
    content: post.content,
    coverPath: post.coverPath,
    coverAlt: post.coverAlt,
    tags: post.tags,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
  })
  const [status, setStatusState] = useState({ status: post.status, publishedAt: post.publishedAt })
  const [save, setSave] = useState<SaveState>({ kind: "saved", at: post.updatedAt })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [liveSlug, setLiveSlug] = useState(post.slug)
  const [slugTouched, setSlugTouched] = useState(post.status === "published" || !post.slug.startsWith("draft-"))
  const [scheduling, setScheduling] = useState(false)
  const [when, setWhen] = useState(lagosParts(post.publishedAt && new Date(post.publishedAt) > new Date() ? post.publishedAt : null))
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const [tagDraft, setTagDraft] = useState("")
  const [coverBusy, setCoverBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const live = status.status === "published"
  const scheduled = live && status.publishedAt !== null && new Date(status.publishedAt) > new Date()
  const words = useMemo(() => wordCount(fields.content), [fields.content])
  const minutes = useMemo(() => readingMinutes(fields.content), [fields.content])
  const dirty = save.kind === "dirty" || save.kind === "error"

  // Latest fields for the timer and for saves started by buttons.
  const latest = useRef(fields)
  latest.current = fields
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saving = useRef<Promise<boolean> | null>(null)

  const doSave = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current)
    if (saving.current) await saving.current
    const f = latest.current
    setSave({ kind: "saving" })
    const input: SaveInput = { id: post.id, ...f }
    const run = savePost(input).then((res) => {
      if (res.ok) {
        setErrors({})
        if (res.slug) setLiveSlug(res.slug)
        // Keep "dirty" if more was typed while this save ran.
        setSave(latest.current === f ? { kind: "saved", at: res.updatedAt ?? new Date().toISOString() } : { kind: "dirty" })
        return true
      }
      setErrors(res.fieldErrors ?? {})
      setSave({ kind: "error", message: res.message ?? Object.values(res.fieldErrors ?? {})[0] ?? "Not saved." })
      return false
    }).catch(() => {
      setSave({ kind: "error", message: "Not saved. Check your connection." })
      return false
    })
    saving.current = run
    const ok = await run
    saving.current = null
    return ok
  }, [post.id])

  function update(patch: Partial<Fields>) {
    setFields((f) => {
      const next = { ...f, ...patch }
      if (patch.title !== undefined && !slugTouched) next.slug = slugify(patch.title)
      return next
    })
    setSave({ kind: "dirty" })
  }

  // Drafts save themselves a moment after typing stops. Live posts wait for "Update", so half-made
  // changes never reach readers.
  useEffect(() => {
    if (save.kind !== "dirty" || live) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void doSave(), 1500)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [fields, save.kind, live, doSave])

  useEffect(() => {
    if (!dirty && save.kind !== "saving") return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty, save.kind])

  // Ctrl+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault()
        void doSave()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [doSave])

  function changeStatus(action: "publish" | "schedule" | "unpublish") {
    setStatusMsg(null)
    start(async () => {
      if (action !== "unpublish" && !(await doSave())) return
      const res = await setStatus({ id: post.id, action, ...(action === "schedule" ? when : {}) })
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {})
        setStatusMsg({ ok: false, text: res.message ?? Object.values(res.fieldErrors ?? {})[0] ?? "That did not work." })
        return
      }
      setStatusState({ status: action === "unpublish" ? "draft" : "published", publishedAt: res.publishedAt ?? null })
      setScheduling(false)
      setStatusMsg({ ok: true, text: action === "publish" ? "Published. It's live now." : action === "schedule" ? "Scheduled." : "Moved back to draft." })
    })
  }

  function addTag(raw: string) {
    const t = raw.trim().replace(/\s+/g, " ").slice(0, 40)
    if (!t || fields.tags.length >= 8 || fields.tags.some((x) => x.toLowerCase() === t.toLowerCase())) return setTagDraft("")
    update({ tags: [...fields.tags, t.charAt(0).toUpperCase() + t.slice(1)] })
    setTagDraft("")
  }

  async function pickCover(file: File) {
    setCoverBusy(true)
    const res = await uploadBlogImage(post.id, file)
    setCoverBusy(false)
    if ("error" in res) return setErrors((e) => ({ ...e, cover: res.error }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== "cover")))
    update({ coverPath: res.path })
  }

  const suggestions = allTags.filter((t) => !fields.tags.includes(t) && (!tagDraft || t.toLowerCase().includes(tagDraft.toLowerCase()))).slice(0, 6)
  const searchTitle = fields.seoTitle || fields.title || "Post title"
  const searchDesc = fields.seoDescription || fields.excerpt || "Add a summary so search engines and social posts show something useful."
  const coverUrl = blogImageUrl(fields.coverPath)

  return (
    <div className="-mt-2">
      {/* Top bar */}
      <div className="sticky top-0 z-30 -mx-1 flex flex-wrap items-center gap-3 rounded-b-xl border-b border-line bg-card/95 px-1 py-3 backdrop-blur">
        <Link href="/admin/blog" className="inline-flex min-h-11 items-center gap-2 font-bold hover:underline">
          <ArrowLeft aria-hidden className="size-5" /> All posts
        </Link>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-sm font-bold",
            scheduled ? "bg-amber-100 text-amber-900" : live ? "bg-primary/10 text-primary" : "bg-mist text-muted-foreground",
          )}
        >
          {scheduled ? "Scheduled" : live ? "Published" : "Draft"}
        </span>
        <p role="status" aria-live="polite" className="flex items-center gap-1.5 text-base text-muted-foreground">
          {save.kind === "saving" && (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" /> Saving…
            </>
          )}
          {save.kind === "saved" && (
            <>
              <Check aria-hidden className="size-4 text-primary" /> Saved {lagosDateTime(save.at).split(", ").pop()}
            </>
          )}
          {save.kind === "dirty" && (live ? "Changes not live yet" : "Unsaved changes")}
          {save.kind === "error" && (
            <span className="flex items-center gap-1.5 font-bold text-destructive">
              <CircleAlert aria-hidden className="size-4" /> {save.message}
            </span>
          )}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={async () => {
              const w = window.open("", "_blank")
              await doSave()
              if (w) w.location.href = `/admin/blog/${post.id}/preview`
            }}
          >
            <Eye aria-hidden /> Preview
          </Button>
          {live ? (
            <Button type="button" disabled={!dirty} loading={save.kind === "saving"} onClick={() => void doSave()}>
              {scheduled ? "Save changes" : "Update live post"}
            </Button>
          ) : (
            <Button type="button" loading={pending} onClick={() => changeStatus("publish")}>
              Publish
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-8 py-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Writing area */}
        <div className="mx-auto w-full max-w-3xl">
          <label htmlFor="post-title" className="sr-only">
            Title
          </label>
          <textarea
            id="post-title"
            rows={1}
            value={fields.title}
            maxLength={160}
            aria-invalid={errors.title ? true : undefined}
            onChange={(e) => update({ title: e.target.value.replace(/\n/g, " ") })}
            placeholder="Post title"
            className="field-sizing-content w-full resize-none overflow-hidden bg-transparent font-heading text-4xl font-extrabold leading-tight text-foreground placeholder:text-muted-foreground/60 focus:outline-none sm:text-5xl"
          />
          {errors.title && <p className="font-bold text-destructive">{errors.title}</p>}
          <RichEditor postId={post.id} initial={post.content} onChange={(content) => update({ content })} />
        </div>

        {/* Settings */}
        <aside aria-label="Post settings" className="flex flex-col gap-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto xl:pb-6">
          <Panel title="Publishing">
            {statusMsg && <p role="status" className={cn("mb-3 font-bold", statusMsg.ok ? "text-primary" : "text-destructive")}>{statusMsg.text}</p>}
            {live && status.publishedAt && (
              <p className="mb-3 text-base">
                {scheduled ? "Goes live" : "Live since"} <strong>{lagosDateTime(status.publishedAt)}</strong>
                {!scheduled && (
                  <>
                    {" · "}
                    <Link href={`/blog/${liveSlug}`} target="_blank" className="font-bold underline underline-offset-4">
                      View
                    </Link>
                  </>
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {(!live || scheduled) && (
                <Button type="button" variant="outline" aria-expanded={scheduling} onClick={() => setScheduling((v) => !v)}>
                  {scheduled ? "Change time" : "Schedule"}
                </Button>
              )}
              {scheduled && (
                <Button type="button" variant="outline" loading={pending} onClick={() => changeStatus("publish")}>
                  Publish now
                </Button>
              )}
              {live && (
                <Button type="button" variant="ghost" loading={pending} onClick={() => changeStatus("unpublish")}>
                  Back to draft
                </Button>
              )}
            </div>
            {scheduling && (
              <div className="mt-3 flex flex-col gap-3 rounded-lg bg-mist p-3">
                <p className="text-base text-muted-foreground">Lagos time. The post appears on the blog at this time.</p>
                <DatePicker id="pub-date" value={when.date} onChange={(date) => setWhen((w) => ({ ...w, date }))} min={new Date().toISOString().slice(0, 10)} max={`${new Date().getUTCFullYear() + 2}-12-31`} />
                <TimePicker id="pub-time" value={when.time} onChange={(time) => setWhen((w) => ({ ...w, time }))} from="00:00" to="23:30" />
                <Button type="button" loading={pending} onClick={() => changeStatus("schedule")}>
                  Schedule post
                </Button>
              </div>
            )}
          </Panel>

          <Panel title="Web address">
            <div className="flex items-center rounded-lg border border-input bg-surface focus-within:outline-3 focus-within:outline-ring">
              <span className="pl-3 text-base whitespace-nowrap text-muted-foreground">/blog/</span>
              <label htmlFor="post-slug" className="sr-only">
                Web address
              </label>
              <input
                id="post-slug"
                value={fields.slug}
                maxLength={100}
                aria-invalid={errors.slug ? true : undefined}
                onChange={(e) => {
                  setSlugTouched(true)
                  update({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })
                }}
                onBlur={() => update({ slug: slugify(fields.slug) })}
                placeholder="made-from-the-title"
                className="min-h-11 min-w-0 flex-1 bg-transparent px-1 pr-3 text-base focus:outline-none"
              />
            </div>
            {errors.slug ? (
              <p className="mt-1.5 text-base font-bold text-destructive">{errors.slug}</p>
            ) : (
              <p className="mt-1.5 text-sm text-muted-foreground">
                {live ? "Changing it breaks links people have already shared." : slugTouched ? "" : "Made from the title until you change it."}
              </p>
            )}
          </Panel>

          <Panel title="Summary" aside={<Counter value={fields.excerpt} max={300} ideal={[80, 200]} />}>
            <label htmlFor="post-excerpt" className="sr-only">
              Summary
            </label>
            <textarea
              id="post-excerpt"
              rows={3}
              maxLength={300}
              value={fields.excerpt}
              onChange={(e) => update({ excerpt: e.target.value })}
              placeholder="One or two sentences shown on the blog page and under the title."
              className={cn(inputClass, "py-2")}
            />
            <p className="mt-1.5 text-sm text-muted-foreground">Left empty, the first lines of the post are used.</p>
          </Panel>

          <Panel title="Cover picture">
            {coverUrl ? (
              <div className="flex flex-col gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverUrl} alt="" className="aspect-[16/9] w-full rounded-lg object-cover" />
                <label className="flex flex-col gap-1">
                  <span className="flex items-center justify-between text-base font-bold">
                    Describe the picture <Counter value={fields.coverAlt} max={200} />
                  </span>
                  <input value={fields.coverAlt} maxLength={200} onChange={(e) => update({ coverAlt: e.target.value })} placeholder="e.g. A caregiver walking with an older man" className={inputClass} />
                </label>
                <Button type="button" variant="ghost" className="self-start" onClick={() => update({ coverPath: null, coverAlt: "" })}>
                  <X aria-hidden /> Remove cover
                </Button>
              </div>
            ) : (
              <label
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input bg-mist/50 p-6 text-center hover:border-foreground"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const f = e.dataTransfer.files[0]
                  if (f) void pickCover(f)
                }}
              >
                {coverBusy ? <Loader2 aria-hidden className="size-6 animate-spin" /> : <ImagePlus aria-hidden className="size-6 text-primary" />}
                <span className="font-bold">{coverBusy ? "Uploading…" : "Add a cover picture"}</span>
                <span className="text-sm text-muted-foreground">JPG, PNG or WebP. Wide pictures work best.</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void pickCover(f)
                    e.target.value = ""
                  }}
                />
              </label>
            )}
            {errors.cover && <p className="mt-2 font-bold text-destructive">{errors.cover}</p>}
          </Panel>

          <Panel title="Topics" aside={<span className="text-sm text-muted-foreground">{fields.tags.length}/8</span>}>
            {fields.tags.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {fields.tags.map((t) => (
                  <li key={t} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-primary/10 pl-3 font-bold text-primary">
                    {t}
                    <button type="button" aria-label={`Remove ${t}`} onClick={() => update({ tags: fields.tags.filter((x) => x !== t) })} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-primary/15">
                      <X aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label htmlFor="tag-input" className="sr-only">
              Add a topic
            </label>
            <input
              id="tag-input"
              value={tagDraft}
              disabled={fields.tags.length >= 8}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault()
                  addTag(tagDraft)
                } else if (e.key === "Backspace" && !tagDraft && fields.tags.length) update({ tags: fields.tags.slice(0, -1) })
              }}
              placeholder="Type a topic and press Enter"
              className={inputClass}
            />
            {suggestions.length > 0 && fields.tags.length < 8 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((t) => (
                  <button key={t} type="button" onClick={() => addTag(t)} className="min-h-8 rounded-full px-3 text-sm ring-1 ring-line hover:bg-mist">
                    + {t}
                  </button>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Search and sharing">
            <div className="rounded-lg bg-white p-3 ring-1 ring-line" aria-label="How it may look on Google">
              <p className="truncate text-sm text-[#4d5156]">
                {SITE} › blog › {fields.slug || "…"}
              </p>
              <p className="line-clamp-2 text-lg leading-snug text-[#1a0dab]">{searchTitle} | Loving Keepers</p>
              <p className="line-clamp-2 text-sm text-[#4d5156]">{searchDesc}</p>
            </div>
            <label className="mt-3 flex flex-col gap-1">
              <span className="flex items-center justify-between text-base font-bold">
                Search title <Counter value={fields.seoTitle} max={70} ideal={[30, 60]} />
              </span>
              <input value={fields.seoTitle} maxLength={70} onChange={(e) => update({ seoTitle: e.target.value })} placeholder={fields.title || "Uses the post title"} className={inputClass} />
            </label>
            <label className="mt-3 flex flex-col gap-1">
              <span className="flex items-center justify-between text-base font-bold">
                Search description <Counter value={fields.seoDescription} max={170} ideal={[110, 160]} />
              </span>
              <textarea rows={3} value={fields.seoDescription} maxLength={170} onChange={(e) => update({ seoDescription: e.target.value })} placeholder="Uses the summary" className={cn(inputClass, "py-2")} />
            </label>
          </Panel>

          <Panel title="Length">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-sm text-muted-foreground">Words</dt>
                <dd className="text-2xl font-bold tabular-nums">{words.toLocaleString("en-NG")}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Reading time</dt>
                <dd className="text-2xl font-bold tabular-nums">{minutes} min</dd>
              </div>
            </dl>
          </Panel>

          <div className="px-1">
            {confirmDelete ? (
              <div className="flex flex-col gap-2 rounded-xl bg-destructive/5 p-4 ring-1 ring-destructive/30">
                <p className="font-bold">Delete this post and its pictures for good?</p>
                <div className="flex gap-2">
                  <Button type="button" className="bg-destructive hover:bg-destructive/90" loading={pending} onClick={() => start(() => deletePost(post.id))}>
                    Delete
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden /> Delete post
              </Button>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
