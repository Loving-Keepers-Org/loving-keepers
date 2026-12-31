"use client"

import * as React from "react"
import { Select as Base } from "@base-ui/react/select"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "cn"
import { popup, trigger } from "./pickers"

// Our own dropdown with the same props as a native <select>: <option> children, value or defaultValue,
// name, onChange and a ref, so it works in plain GET forms, controlled state and react-hook-form alike.
// A hidden native select keeps the value for form posts and for react-hook-form's ref.

type Opt = { value: string; label: string; disabled: boolean }

// The list cannot use "" as an item value, so the empty choice ("All areas") is stored under this key.
const EMPTY = "\u0000empty"
const toItem = (v: string) => (v === "" ? EMPTY : v)
const fromItem = (v: string) => (v === EMPTY ? "" : v)

function text(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(text).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return text(node.props.children)
  return ""
}

function options(children: React.ReactNode): Opt[] {
  const out: Opt[] = []
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>(child)) return
    if (child.type === React.Fragment) return void out.push(...options(child.props.children))
    if (child.type !== "option") return
    const label = text(child.props.children)
    out.push({ value: child.props.value === undefined ? label : String(child.props.value), label, disabled: !!child.props.disabled })
  })
  return out
}

type Props = Omit<React.ComponentProps<"select">, "value" | "defaultValue"> & { value?: string | number; defaultValue?: string | number }

function Select({ className, children, value, defaultValue, onChange, onBlur, name, id, disabled, ref, ...rest }: Props) {
  const opts = options(children)
  const controlled = value !== undefined
  const [own, setOwn] = React.useState(String(defaultValue ?? opts[0]?.value ?? ""))
  const current = controlled ? String(value) : own
  const native = React.useRef<HTMLSelectElement | null>(null)
  const button = React.useRef<HTMLButtonElement | null>(null)

  // react-hook-form sets the starting value on the native select through its ref: show it.
  React.useEffect(() => {
    if (!controlled && native.current && native.current.value !== own) setOwn(native.current.value)
    // Only on mount: later changes come through onValueChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setNative = React.useCallback(
    (el: HTMLSelectElement | null) => {
      native.current = el
      // Errors focus the field: send focus to the visible button.
      if (el) el.focus = () => button.current?.focus()
      if (typeof ref === "function") ref(el)
      else if (ref) ref.current = el
    },
    [ref],
  )

  function pick(item: string) {
    const v = fromItem(item)
    if (!controlled) setOwn(v)
    if (native.current) native.current.value = v
    const target = native.current ?? ({ value: v, name } as HTMLSelectElement)
    onChange?.({ target, currentTarget: target, type: "change" } as React.ChangeEvent<HTMLSelectElement>)
  }

  const items = opts.map((o) => ({ value: toItem(o.value), label: o.label }))
  const selected = opts.some((o) => o.value === current) ? toItem(current) : null

  return (
    <div className={cn("relative", className)}>
      <select
        ref={setNative}
        name={name}
        value={current}
        onChange={() => {}}
        disabled={disabled}
        aria-hidden
        tabIndex={-1}
        className="sr-only"
      >
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Base.Root
        items={items}
        value={selected}
        onValueChange={(v) => v !== null && pick(v as string)}
        onOpenChange={(open) => {
          if (!open && onBlur && native.current) onBlur({ target: native.current, type: "blur" } as React.FocusEvent<HTMLSelectElement>)
        }}
        disabled={disabled}
        modal={false}
      >
        <Base.Trigger ref={button} id={id} className={cn(trigger, "disabled:cursor-not-allowed disabled:bg-mist")} {...(rest as Record<string, unknown>)}>
          <Base.Value className="min-w-0 flex-1 truncate data-placeholder:text-muted-foreground" placeholder="Choose" />
          <Base.Icon className="shrink-0 transition-transform duration-150 in-data-popup-open:rotate-180">
            <ChevronDown aria-hidden className="size-5" />
          </Base.Icon>
        </Base.Trigger>
        <Base.Portal>
          <Base.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
            <Base.Popup className={cn(popup, "min-w-(--anchor-width) max-w-[calc(100vw-2rem)]")}>
              <Base.List className="max-h-[min(22rem,var(--available-height))] scroll-py-1.5 overflow-y-auto overscroll-contain">
                {opts.map((o) => (
                  <Base.Item
                    key={o.value}
                    value={toItem(o.value)}
                    disabled={o.disabled}
                    className="flex min-h-11 cursor-default items-center gap-3 rounded-xl px-3 py-2 outline-none select-none data-disabled:opacity-50 data-highlighted:bg-mist data-selected:font-bold"
                  >
                    <Base.ItemText className="min-w-0 flex-1">{o.label}</Base.ItemText>
                    <Base.ItemIndicator className="shrink-0 text-accent">
                      <Check aria-hidden className="size-5" />
                    </Base.ItemIndicator>
                  </Base.Item>
                ))}
              </Base.List>
            </Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      </Base.Root>
    </div>
  )
}

export { Select }
