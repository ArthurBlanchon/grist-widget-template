import type { ComponentProps, ReactNode } from "react"

import { cn } from "@/lib/utils"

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

/** A few words in the middle of the space left: alone in the shell, the middle of the widget. */
export function WidgetNote({ children, role }: { children: ReactNode; role?: "alert" }) {
  return <p role={role} className="m-auto max-w-sm text-center text-sm text-muted-foreground">{children}</p>
}
