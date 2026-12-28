"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { NavigationMenu } from "@base-ui/react/navigation-menu"
import { Dialog } from "@base-ui/react/dialog"
import {
  ArrowRight,
  Calculator,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardPen,
  Globe,
  HeartHandshake,
  Info,
  ListOrdered,
  LogIn,
  Menu,
  Tags,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { cn } from "cn"
import { Mark } from "@/components/brand/mark"
import { ChildIcon, HomeHelpIcon, OlderParentIcon } from "@/components/brand/care-icons"
import {
  BOOK_CARE_HREF,
  CAREGIVER_MENU,
  HOW_IT_WORKS_MENU,
  SERVICES_SIDE,
  type MenuIcon,
  type MenuLink,
  type ServiceGroupMenu,
} from "./links"

const ICONS: Record<MenuIcon, React.ComponentType<{ className?: string }>> = {
  older: OlderParentIcon,
  child: ChildIcon,
  home: HomeHelpIcon,
  steps: ListOrdered,
  abroad: Globe,
  circle: Users,
  questions: CircleHelp,
  about: Info,
  why: HeartHandshake,
  pay: Wallet,
  apply: ClipboardPen,
  login: LogIn,
  prices: Tags,
  estimate: Calculator,
  packages: CalendarDays,
}

const bookCare =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-4 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px sm:px-5"

/**
 * Public site header. On the home page it sits over the hero photo, transparent with white text,
 * and turns solid when a menu opens; elsewhere it is a solid bar. Once the page scrolls it becomes
 * a floating pill and stays at the top of the screen. Large screens get dropdown menus (Services lists every service); phones get a full-screen menu with sections that open in place. "Book care"
 * is always visible.
 */
export function HeaderBar({ services }: { services: ServiceGroupMenu[] }) {
  const path = usePathname()
  const overHero = path === "/"
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Three looks: clear over the home page photo; a full-width bar; and, once the page scrolls, a
  // floating pill. Bar and pill are the same height, so pages under a sticky header do not jump.
  const pill = scrolled
  const clear = overHero && !pill && !menuOpen

  return (
    <header
      className={cn(
        "inset-x-0 top-0 z-40 transition-[padding,background-color,box-shadow] duration-300 ease-out motion-reduce:transition-none",
        overHero ? "fixed" : "sticky",
        pill
          ? "px-3 pt-3 text-foreground"
          : clear
            ? "bg-linear-to-b from-black/45 to-transparent text-white"
            : "bg-surface text-foreground shadow-[0_1px_0_var(--line)]",
      )}
    >
      <div
        className={cn(
          "mx-auto flex items-center justify-between gap-2 transition-[max-width,border-radius,background-color,box-shadow,padding] duration-300 ease-out motion-reduce:transition-none",
          pill
            ? "max-w-5xl rounded-full bg-surface/90 py-1.5 pr-1.5 pl-4 shadow-[0_8px_30px_rgb(31_38_41/0.12)] ring-1 ring-line backdrop-blur-md sm:pl-5"
            : "max-w-6xl px-5 py-3",
        )}
      >
        <Link
          href="/"
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap font-heading text-lg font-extrabold max-[390px]:gap-1 max-[390px]:text-base sm:text-xl",
            clear ? "text-white" : "text-accent",
          )}
        >
          <Mark tone={clear ? "white" : "colour"} className="size-8 shrink-0" />
          <span className="max-[359px]:sr-only">Loving Keepers</span>
        </Link>

        <DesktopNav services={services} clear={clear} onOpenChange={setMenuOpen} path={path} />

        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/log-in"
            className={cn(
              "inline-flex min-h-11 items-center rounded-md px-3 font-bold whitespace-nowrap underline-offset-4 hover:underline max-xl:hidden",
            )}
          >
            Log in
          </Link>
          <Link href={BOOK_CARE_HREF} className={cn(bookCare, pill && "rounded-full")}>
            Book care
          </Link>
          <MobileMenu services={services} clear={clear} pill={pill} />
        </div>
      </div>
    </header>
  )
}

// ---------------------------------------------------------------------------
// Large screens: dropdowns (Base UI Navigation Menu: hover or click, arrow keys, Esc to close)
// ---------------------------------------------------------------------------

function DesktopNav({
  services,
  clear,
  onOpenChange,
  path,
}: {
  services: ServiceGroupMenu[]
  clear: boolean
  onOpenChange: (open: boolean) => void
  path: string
}) {
  const trigger = cn(
    "group inline-flex min-h-11 items-center gap-1 rounded-md px-3 font-bold whitespace-nowrap transition-colors duration-150 outline-none focus-visible:outline-3 focus-visible:outline-offset-2",
    clear
      ? "hover:bg-white/15 data-[popup-open]:bg-white/15 focus-visible:outline-white"
      : "hover:bg-mist data-[popup-open]:bg-mist focus-visible:outline-ring",
  )
  const chevron = "size-4 transition-transform duration-200 group-data-[popup-open]:rotate-180 motion-reduce:transition-none"
  const isCurrent = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

  return (
    <NavigationMenu.Root
      aria-label="Main"
      className="max-xl:hidden"
      onValueChange={(value) => onOpenChange(value != null)}
    >
      <NavigationMenu.List className="flex items-center gap-1">
        <NavigationMenu.Item value="services">
          <NavigationMenu.Trigger className={cn(trigger, isCurrent("/services") && "underline decoration-2 underline-offset-8")}>
            Services
            <ChevronDown aria-hidden className={chevron} />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className={content}>
            <ServicesPanel services={services} />
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item>
          <NavigationMenu.Link
            render={<Link href="/pricing" />}
            aria-current={isCurrent("/pricing") ? "page" : undefined}
            className={cn(trigger, isCurrent("/pricing") && "underline decoration-2 underline-offset-8")}
          >
            Pricing
          </NavigationMenu.Link>
        </NavigationMenu.Item>

        <NavigationMenu.Item value="how">
          <NavigationMenu.Trigger className={cn(trigger, (isCurrent("/how-it-works") || isCurrent("/faq") || isCurrent("/about")) && "underline decoration-2 underline-offset-8")}>
            How it works
            <ChevronDown aria-hidden className={chevron} />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className={content}>
            <LinkList links={HOW_IT_WORKS_MENU} />
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item>
          <NavigationMenu.Link
            render={<Link href="/safety" />}
            aria-current={isCurrent("/safety") ? "page" : undefined}
            className={cn(trigger, isCurrent("/safety") && "underline decoration-2 underline-offset-8")}
          >
            Safety &amp; trust
          </NavigationMenu.Link>
        </NavigationMenu.Item>

        <NavigationMenu.Item value="caregivers">
          <NavigationMenu.Trigger className={cn(trigger, isCurrent("/for-caregivers") && "underline decoration-2 underline-offset-8")}>
            For caregivers
            <ChevronDown aria-hidden className={chevron} />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className={content}>
            <LinkList links={CAREGIVER_MENU} />
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item>
          <NavigationMenu.Link
            render={<Link href="/contact" />}
            aria-current={isCurrent("/contact") ? "page" : undefined}
            className={cn(trigger, isCurrent("/contact") && "underline decoration-2 underline-offset-8")}
          >
            Contact
          </NavigationMenu.Link>
        </NavigationMenu.Item>
      </NavigationMenu.List>

      <NavigationMenu.Portal>
        <NavigationMenu.Positioner
          sideOffset={12}
          collisionPadding={{ top: 8, bottom: 8, left: 20, right: 20 }}
          className="z-50 box-border transition-[top,left,right,bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[instant]:transition-none motion-reduce:transition-none"
        >
          <NavigationMenu.Popup className="relative h-[var(--popup-height)] w-[var(--popup-width)] origin-[var(--transform-origin)] rounded-xl bg-surface text-foreground shadow-[0_12px_40px_rgb(31_38_41/0.16)] ring-1 ring-line transition-[opacity,transform,width,height,scale] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <NavigationMenu.Viewport className="relative h-full w-full overflow-hidden" />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  )
}

const content =
  "h-full w-max p-3 transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 data-[starting-style]:data-[activation-direction=left]:-translate-x-1/4 data-[starting-style]:data-[activation-direction=right]:translate-x-1/4 data-[ending-style]:data-[activation-direction=left]:translate-x-1/4 data-[ending-style]:data-[activation-direction=right]:-translate-x-1/4 motion-reduce:transition-none"

function MenuItemLink({ link, compact = false }: { link: MenuLink; compact?: boolean }) {
  const Icon = link.icon ? ICONS[link.icon] : null
  return (
    <NavigationMenu.Link
      render={<Link href={link.href} />}
      className="flex gap-3 rounded-md p-3 outline-none hover:bg-mist focus-visible:bg-mist focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
    >
      {Icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-mist text-foreground">
          <Icon aria-hidden className="size-5" />
        </span>
      )}
      <span className="flex flex-col">
        <span className="font-bold">{link.label}</span>
        {link.meta && <span className="text-base text-muted-foreground">{link.meta}</span>}
        {!compact && link.description && <span className="text-base text-muted-foreground">{link.description}</span>}
      </span>
    </NavigationMenu.Link>
  )
}

function LinkList({ links }: { links: MenuLink[] }) {
  return (
    <ul className="grid w-[24rem] gap-0.5">
      {links.map((l) => (
        <li key={l.href}>
          <MenuItemLink link={l} />
        </li>
      ))}
    </ul>
  )
}

function ServicesPanel({ services }: { services: ServiceGroupMenu[] }) {
  const groups = services.filter((g) => g.links.length > 0)
  return (
    <div className="grid w-[min(60rem,calc(100vw-40px))] grid-cols-[1fr_17rem]">
      <div className="grid grid-cols-3 gap-2 p-2">
        {groups.length === 0 && (
          <p className="col-span-3 p-3 text-muted-foreground">See every service and its price on the services page.</p>
        )}
        {groups.map((g) => {
          const Icon = ICONS[g.icon]
          return (
            <section key={g.title} aria-label={g.title}>
              <h3 className="flex items-center gap-2 px-3 pt-2 pb-1 text-base font-bold text-muted-foreground">
                <Icon aria-hidden className="size-5" />
                {g.title}
              </h3>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <NavigationMenu.Link
                      render={<Link href={l.href} />}
                      className="flex flex-col rounded-md px-3 py-2.5 outline-none hover:bg-mist focus-visible:bg-mist focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
                    >
                      <span className="font-bold">{l.label}</span>
                      <span className="text-base text-muted-foreground">{l.meta}</span>
                    </NavigationMenu.Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      <div className="flex flex-col gap-0.5 rounded-lg bg-bg p-2">
        {SERVICES_SIDE.map((l) => (
          <MenuItemLink key={l.href} link={l} />
        ))}
        <NavigationMenu.Link
          render={<Link href={BOOK_CARE_HREF} />}
          className="mt-auto inline-flex min-h-11 items-center justify-between gap-2 rounded-md bg-primary px-4 font-bold text-primary-foreground outline-none hover:bg-accent-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Book care
          <ArrowRight aria-hidden className="size-5" />
        </NavigationMenu.Link>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Phones and tablets: a full-screen menu (Base UI Dialog: focus stays inside, Esc closes)
// ---------------------------------------------------------------------------

function MobileMenu({ services, clear, pill }: { services: ServiceGroupMenu[]; clear: boolean; pill: boolean }) {
  const [open, setOpen] = useState(false)
  const path = usePathname()
  useEffect(() => setOpen(false), [path])
  const close = () => setOpen(false)

  const row =
    "flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-lg font-bold hover:bg-mist focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
  const sub = "flex min-h-11 items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-mist"

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Menu"
        className={cn(
          "flex size-11 items-center justify-center xl:hidden",
          pill ? "rounded-full" : "rounded-md",
          clear ? "hover:bg-white/15" : "hover:bg-mist",
        )}
      >
        <Menu aria-hidden className="size-6" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup className="fixed inset-0 z-50 flex flex-col bg-surface text-foreground transition-[opacity,translate] duration-200 data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 motion-reduce:transition-none xl:hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <Dialog.Title className="inline-flex min-h-11 items-center gap-2 font-heading text-lg font-extrabold text-accent">
              <Mark className="size-8" />
              Menu
            </Dialog.Title>
            <Dialog.Close aria-label="Close menu" className="flex size-11 items-center justify-center rounded-md hover:bg-mist">
              <X aria-hidden className="size-6" />
            </Dialog.Close>
          </div>

          <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
            <ul className="flex flex-col">
              <li>
                <Section title="Services">
                  {services
                    .filter((g) => g.links.length > 0)
                    .map((g) => (
                      <div key={g.title} className="mt-2">
                        <p className="px-3 pb-1 text-base font-bold text-muted-foreground">{g.title}</p>
                        <ul>
                          {g.links.map((l) => (
                            <li key={l.href}>
                              <Link href={l.href} onClick={close} className={sub}>
                                <span>{l.label}</span>
                                <span className="shrink-0 text-base text-muted-foreground">{l.meta}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  <ul className="mt-2 border-t border-line pt-2">
                    {SERVICES_SIDE.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} onClick={close} className={sub}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Section>
              </li>
              <li>
                <Link href="/pricing" onClick={close} className={row}>
                  Pricing
                </Link>
              </li>
              <li>
                <Section title="How it works">
                  <SimpleList links={HOW_IT_WORKS_MENU} onPick={close} className={sub} />
                </Section>
              </li>
              <li>
                <Link href="/safety" onClick={close} className={row}>
                  Safety &amp; trust
                </Link>
              </li>
              <li>
                <Section title="For caregivers">
                  <SimpleList links={CAREGIVER_MENU} onPick={close} className={sub} />
                </Section>
              </li>
              <li>
                <Link href="/contact" onClick={close} className={row}>
                  Contact us
                </Link>
              </li>
            </ul>
          </nav>

          <div className="grid grid-cols-2 gap-3 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Link
              href="/log-in"
              onClick={close}
              className="inline-flex min-h-12 items-center justify-center rounded-md border-2 border-foreground font-bold hover:bg-mist"
            >
              Log in
            </Link>
            <Link
              href={BOOK_CARE_HREF}
              onClick={close}
              className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary font-bold text-primary-foreground hover:bg-accent-hover"
            >
              Book care
            </Link>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A section of the phone menu that opens in place (native <details>: no script needed). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-3 text-lg font-bold hover:bg-mist focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden className="size-5 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="pb-3 pl-2">{children}</div>
    </details>
  )
}

function SimpleList({ links, onPick, className }: { links: MenuLink[]; onPick: () => void; className: string }) {
  return (
    <ul>
      {links.map((l) => (
        <li key={l.href}>
          <Link href={l.href} onClick={onPick} className={className}>
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}
