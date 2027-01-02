"use client"

import { useEffect, useRef, useState } from "react"
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import StarterKit from "@tiptap/starter-kit"
import Image from "@tiptap/extension-image"
import { Placeholder } from "@tiptap/extensions"
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"
import { createImageUpload } from "@/app/admin/blog/actions"
import type { Doc } from "@/lib/blog/content"
import { shrinkImage } from "@/lib/image"
import { uploadToSignedUrl } from "@/lib/upload"
import { BLOG_BUCKET } from "@/lib/blog/images"

// The post body editor. What you see matches the published page: the writing area uses the same
// .blog-prose styles. Only what the public page can show is offered (see cleanDoc).

/** Uploads a picture into the post's folder and returns its public address, or an error message. */
export async function uploadBlogImage(postId: string, file: File): Promise<{ url: string; path: string } | { error: string }> {
  const blob = await shrinkImage(file, 2000)
  const type = blob.type || file.type
  const start = await createImageUpload({ postId, contentType: type, size: blob.size })
  if (!start.ok) return { error: start.message }
  const ok = await uploadToSignedUrl(BLOG_BUCKET, start.path, start.token, blob)
  return ok ? { url: start.url, path: start.path } : { error: "The picture did not upload. Try again." }
}

function ToolButton({ icon: Icon, label, active, disabled, onClick }: { icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-lg text-foreground hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring disabled:opacity-40",
        active && "bg-primary/10 text-primary",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </button>
  )
}

const Divider = () => <span aria-hidden className="mx-1 h-6 w-px bg-line" />

function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const [href, setHref] = useState<string>(editor.getAttributes("link").href ?? "")
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  function apply() {
    const v = href.trim()
    if (!v) editor.chain().focus().extendMarkRange("link").unsetLink().run()
    else {
      const url = /^(https?:|mailto:|tel:|\/|#)/i.test(v) ? v : `https://${v}`
      if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: v, marks: [{ type: "link", attrs: { href: url } }] }).run()
      else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run()
    }
    onDone()
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <label htmlFor="link-href" className="sr-only">
        Link address
      </label>
      <input
        ref={input}
        id="link-href"
        value={href}
        onChange={(e) => setHref(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onDone()}
        placeholder="https://… or /services"
        className="min-h-10 min-w-0 flex-1 rounded-lg border border-input bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-ring"
      />
      <button type="submit" className="min-h-10 rounded-full bg-primary px-4 font-bold text-primary-foreground hover:bg-accent-hover">
        Apply
      </button>
      {editor.isActive("link") && (
        <button
          type="button"
          onClick={() => {
            editor.chain().focus().extendMarkRange("link").unsetLink().run()
            onDone()
          }}
          className="min-h-10 rounded-full px-3 font-bold hover:bg-mist"
        >
          Remove
        </button>
      )}
      <button type="button" onClick={onDone} className="min-h-10 rounded-full px-3 hover:bg-mist">
        Cancel
      </button>
    </form>
  )
}

function ImageAlt({ editor }: { editor: Editor }) {
  const alt = useEditorState({ editor, selector: ({ editor }) => (editor.getAttributes("image").alt as string) ?? "" })
  return (
    <label className="flex items-center gap-2 rounded-xl bg-foreground p-2 pl-3 text-white shadow-lg">
      <span className="text-sm font-bold whitespace-nowrap">Describe the picture</span>
      <input
        value={alt}
        maxLength={200}
        onChange={(e) => editor.chain().updateAttributes("image", { alt: e.target.value }).run()}
        placeholder="For people who can't see it"
        className="min-h-9 w-64 rounded-lg bg-white px-2 text-base text-foreground"
      />
    </label>
  )
}

const NO_STATE = { h2: false, h3: false, bold: false, italic: false, underline: false, strike: false, code: false, link: false, bullet: false, ordered: false, quote: false, undo: false, redo: false }

/** The body as text for spotting real edits: the empty line the editor keeps at the end doesn't count. */
function comparable(doc: Doc): string {
  const content = [...(doc.content ?? [])]
  while (content.length && content[content.length - 1].type === "paragraph" && !content[content.length - 1].content?.length) content.pop()
  return JSON.stringify(content)
}

export function RichEditor({ postId, initial, onChange }: { postId: string; initial: Doc; onChange: (doc: Doc) => void }) {
  const [linking, setLinking] = useState(false)
  const [uploading, setUploading] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const changed = useRef(onChange)
  changed.current = onChange
  const editorRef = useRef<Editor | null>(null)
  const baseline = useRef<string | null>(null)

  async function addImages(files: File[], pos?: number) {
    const editor = editorRef.current
    if (!editor) return
    setProblem(null)
    for (const file of files.filter((f) => f.type.startsWith("image/"))) {
      setUploading((n) => n + 1)
      const res = await uploadBlogImage(postId, file)
      setUploading((n) => n - 1)
      if ("error" in res) {
        setProblem(res.error)
        continue
      }
      const chain = editor.chain().focus()
      ;(pos !== undefined ? chain.insertContentAt(pos, { type: "image", attrs: { src: res.url, alt: "" } }) : chain.setImage({ src: res.url, alt: "" })).run()
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer", target: null } },
      }),
      Image.configure({ allowBase64: false }),
      Placeholder.configure({ placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : "Start writing, or press the picture button to add a photo…") }),
    ],
    content: initial,
    editorProps: {
      attributes: { class: "blog-prose tiptap-editor min-h-[60vh] py-6 focus:outline-none", "aria-label": "Post body" },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"))
        if (moved || !files.length) return false
        event.preventDefault()
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        void addImages(files, pos)
        return true
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"))
        if (!files.length) return false
        event.preventDefault()
        void addImages(files)
        return true
      },
    },
    // The editor tidies the stored content as it loads; only real edits count as changes.
    onCreate: ({ editor }) => {
      baseline.current = comparable(editor.getJSON() as Doc)
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON()
      const text = comparable(json as Doc)
      if (text === baseline.current) return
      baseline.current = text
      changed.current(json as Doc)
    },
  })
  editorRef.current = editor

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e ? {
        h2: e.isActive("heading", { level: 2 }),
        h3: e.isActive("heading", { level: 3 }),
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        code: e.isActive("code"),
        link: e.isActive("link"),
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        quote: e.isActive("blockquote"),
        undo: e.can().undo(),
        redo: e.can().redo(),
      } : null,
  }) ?? NO_STATE

  if (!editor) return <div className="min-h-[60vh] animate-pulse rounded-xl bg-mist" />
  const c = () => editor.chain().focus()

  return (
    <div>
      <div role="toolbar" aria-label="Formatting" className="sticky top-[68px] z-20 -mx-2 flex flex-col gap-2 border-b border-line bg-card/95 px-2 py-2 backdrop-blur">
        <div className="flex flex-wrap items-center">
          <ToolButton icon={Heading2} label="Heading" active={state.h2} onClick={() => c().toggleHeading({ level: 2 }).run()} />
          <ToolButton icon={Heading3} label="Subheading" active={state.h3} onClick={() => c().toggleHeading({ level: 3 }).run()} />
          <Divider />
          <ToolButton icon={Bold} label="Bold (Ctrl+B)" active={state.bold} onClick={() => c().toggleBold().run()} />
          <ToolButton icon={Italic} label="Italic (Ctrl+I)" active={state.italic} onClick={() => c().toggleItalic().run()} />
          <ToolButton icon={Underline} label="Underline (Ctrl+U)" active={state.underline} onClick={() => c().toggleUnderline().run()} />
          <ToolButton icon={Strikethrough} label="Strikethrough" active={state.strike} onClick={() => c().toggleStrike().run()} />
          <ToolButton icon={Code} label="Code" active={state.code} onClick={() => c().toggleCode().run()} />
          <ToolButton icon={Link2} label="Link (Ctrl+K)" active={state.link} onClick={() => setLinking((v) => !v)} />
          <Divider />
          <ToolButton icon={List} label="Bulleted list" active={state.bullet} onClick={() => c().toggleBulletList().run()} />
          <ToolButton icon={ListOrdered} label="Numbered list" active={state.ordered} onClick={() => c().toggleOrderedList().run()} />
          <ToolButton icon={Quote} label="Quote" active={state.quote} onClick={() => c().toggleBlockquote().run()} />
          <ToolButton icon={Minus} label="Divider line" onClick={() => c().setHorizontalRule().run()} />
          <ToolButton icon={ImagePlus} label="Add a picture" onClick={() => fileInput.current?.click()} />
          <Divider />
          <ToolButton icon={Undo2} label="Undo (Ctrl+Z)" disabled={!state.undo} onClick={() => c().undo().run()} />
          <ToolButton icon={Redo2} label="Redo (Ctrl+Shift+Z)" disabled={!state.redo} onClick={() => c().redo().run()} />
          {uploading > 0 && (
            <span role="status" className="ml-2 inline-flex items-center gap-2 text-base text-muted-foreground">
              <Loader2 aria-hidden className="size-4 animate-spin" /> Uploading picture…
            </span>
          )}
        </div>
        {linking && <LinkForm editor={editor} onDone={() => setLinking(false)} />}
        {problem && (
          <p role="alert" className="text-base font-bold text-destructive">
            {problem}
          </p>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          void addImages([...(e.target.files ?? [])])
          e.target.value = ""
        }}
      />

      <BubbleMenu editor={editor} shouldShow={({ editor: e, state: s }) => !s.selection.empty && !e.isActive("image") && !linking} className="z-50 flex items-center gap-0.5 rounded-xl bg-surface p-1 shadow-lg ring-1 ring-line">
        <ToolButton icon={Bold} label="Bold" active={state.bold} onClick={() => c().toggleBold().run()} />
        <ToolButton icon={Italic} label="Italic" active={state.italic} onClick={() => c().toggleItalic().run()} />
        <ToolButton icon={Underline} label="Underline" active={state.underline} onClick={() => c().toggleUnderline().run()} />
        <ToolButton icon={Link2} label="Link" active={state.link} onClick={() => setLinking(true)} />
        {state.link && <ToolButton icon={Unlink} label="Remove link" onClick={() => c().extendMarkRange("link").unsetLink().run()} />}
        <Divider />
        <ToolButton icon={Heading2} label="Heading" active={state.h2} onClick={() => c().toggleHeading({ level: 2 }).run()} />
        <ToolButton icon={Quote} label="Quote" active={state.quote} onClick={() => c().toggleBlockquote().run()} />
      </BubbleMenu>
      <BubbleMenu editor={editor} pluginKey="imageMenu" className="z-50" shouldShow={({ editor: e }) => e.isActive("image")}>
        <ImageAlt editor={editor} />
      </BubbleMenu>

      <EditorContent
        editor={editor}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault()
            setLinking(true)
          }
        }}
      />
    </div>
  )
}
