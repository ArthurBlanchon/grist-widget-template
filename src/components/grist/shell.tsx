import type { ComponentProps, ReactNode, Ref } from "react"

import { PanelLeftCloseIcon, PanelLeftOpenIcon, PlusIcon } from "lucide-react"
import { useMessages } from "grist-widget-sdk"

import { messages } from "@/components/grist/messages"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/**
 * The widget's `<main>`: as tall as its frame in Grist, never taller (what
 * scrolls is inside it). What holds it is as tall, so that under the SDK's
 * alerts it takes the room they leave; where they leave too little, the page
 * scrolls. `bare`: no padding nor gap, for a widget that draws edge to edge (a
 * board, a chart, a map).
 */
export function WidgetShell({ bare = false, className, ...props }: ComponentProps<"main"> & { bare?: boolean }) {
  return <main className={cn("flex h-svh min-h-[min(12rem,100svh)] flex-col bg-background text-foreground [div:has(>&)]:h-svh", bare ? null : "gap-3 p-3", className)} {...props} />
}

/**
 * The header every widget's page starts with: its title, what it counts
 * after it (in the title's place in a narrow section), then its own buttons,
 * the settings' last. There from the start, before Grist has sent a row.
 * `countFirst`: what it counts is read before a title that names it, as one
 * title ("20 Projects"), and the title stays in a narrow section.
 */
export function WidgetHeader({ title, count, countRef, besideRef, leadRef, countFirst = false, children }: { title: ReactNode; count?: ReactNode; countRef?: Ref<HTMLParagraphElement>; besideRef?: Ref<HTMLDivElement>; leadRef?: Ref<HTMLDivElement>; countFirst?: boolean; children?: ReactNode }) {
  const counted = cn("empty:hidden", countFirst ? "font-medium" : "text-xs text-muted-foreground")
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
      <div className={cn("mr-auto flex min-w-0 items-baseline", countFirst ? "gap-1" : "gap-2")}>
        {/* Before everything: what opens or closes a part of the heart (the frame's Lead). */}
        <div ref={leadRef} className="order-first flex items-center self-center empty:hidden" />
        <h1 className={cn("font-medium", countFirst ? "order-last truncate" : "max-sm:has-[~p:not(:empty)]:sr-only")}>{title}</h1>
        <p className={counted}>{count}</p>
        {/* What is put there from elsewhere (the frame's Count) has a place of its own: React keeps `count`'s. */}
        <p ref={countRef} className={counted} />
        {/* Right after the title and its count: what moves the heart's view (the frame's Beside), not its tools. */}
        <div ref={besideRef} className="order-last ml-1 flex items-center gap-2 self-center empty:hidden" />
      </div>
      {/* Together: the settings' button never goes alone on a second line. */}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}

/**
 * The header's one way to add what the widget shows, in its words ("Add to Projects",
 * "New card"): the same button in every widget, before the settings'. A narrow
 * section keeps the icon; the name stays for a screen reader.
 */
export function NewButton({ children, ...props }: Omit<ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button size="sm" {...props}>
      <PlusIcon aria-hidden="true" />
      <span className="max-w-48 truncate max-sm:sr-only">{children}</span>
    </Button>
  )
}

/**
 * The header's first button, where the heart has a side to close (a list beside a timeline): the same sign in every
 * widget, before the title. `name` says what it does now, for a screen reader and the mouse.
 */
export function SideButton({ open, name, ...props }: Omit<ComponentProps<typeof Button>, "size" | "variant" | "children"> & { open: boolean; name: string }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-expanded={open} aria-label={name} title={name} {...props}>
      {open ? <PanelLeftCloseIcon aria-hidden="true" /> : <PanelLeftOpenIcon aria-hidden="true" />}
    </Button>
  )
}

/** A few words in the middle of the space left: alone in the shell, the middle of the widget. */
export function WidgetNote({ children, role }: { children: ReactNode; role?: "alert" }) {
  return <p role={role} className="m-auto max-w-sm text-center text-sm text-muted-foreground">{children}</p>
}

const SHAPES = {
  /** Lines one under another: a list, a timeline, a form. */
  rows: { box: "flex-col", parts: ["h-8 w-full", "h-8 w-11/12", "h-8 w-full", "h-8 w-4/5", "h-8 w-full", "h-8 w-2/3"] },
  /** Columns of cards. */
  board: { box: "", parts: ["h-full w-64 shrink-0", "h-3/5 w-64 shrink-0", "h-4/5 w-64 shrink-0", "h-2/5 w-64 shrink-0"] },
  /** Bars on a line. */
  chart: { box: "items-end", parts: ["h-2/5 flex-1", "h-4/5 flex-1", "h-3/5 flex-1", "h-full flex-1", "h-1/2 flex-1", "h-1/3 flex-1"] },
} as const

/**
 * In place of the content while Grist is read (the rows, then what the
 * widget needs of the table): the grey shapes of what comes, in the room it
 * will take, so that nothing is drawn twice nor moves when it does. Every
 * widget waits with it, under its header (its title, its settings), never
 * with words nor with a first draft of its content.
 */
export function WidgetSkeleton({ shape = "rows" }: { shape?: keyof typeof SHAPES }) {
  const t = useMessages(messages)
  const { box, parts } = SHAPES[shape]
  return (
    <div role="status" aria-label={t("loading")} className={cn("flex min-h-0 flex-1 animate-pulse gap-3 overflow-hidden p-3 motion-reduce:animate-none", box)}>
      {parts.map((part, i) => (
        <div key={i} className={cn("rounded-lg bg-muted", part)} />
      ))}
    </div>
  )
}
