import { createContext } from "react"

import type { GristCell, GristColumnInfo } from "grist-widget-sdk"

import type { Note, Table } from "@/components/grist/frame"
import type { RefShown } from "@/components/grist/ref-shown"
import type { Row } from "@/components/grist/rows"
import type { useRefOptions } from "@/components/grist/use-grist-form"

/** What the frame gives to its own parts inside the heart: `Count`, `Tools`, `useTable`, `Box`. The Gantt chart takes `putOrAsk`, and says any other refusal itself, above its bars. */
export type FrameValue = {
  count: HTMLElement | null
  tools: HTMLElement | null
  beside: HTMLElement | null
  lead: HTMLElement | null
  follow: (tableId: string) => () => void
  table: (tableId: string) => Table
  /** The section's table. */
  own: string
  text: (row: Row, column: string) => string
  /** What a row is called, for a screen reader and a message. */
  nameOf: (row: Row) => string
  /** Writes cells of a row, over what `row` says they were; done once the page shows them. */
  put: (row: Row, cells: Readonly<Record<string, GristCell>>) => Promise<unknown>
  /** The same, for a change made in one gesture: over someone else's, it isn't written, false, and the page asks whether to. */
  putOrAsk: (row: Row, cells: Readonly<Record<string, GristCell>>) => Promise<boolean>
  say: (note: Note | null) => void
  /** Asks something of the person, and waits: it stays until `null` takes it away. `who`: the part that asks, one question each. */
  ask: (who: string, question: Note | null) => void
  refuse: (err: unknown) => void
  /** Asks for the rows a reference can point to, in `refs`. */
  list: (column: GristColumnInfo) => void
  refs: ReturnType<typeof useRefOptions>
  /** The section's columns and cells with what the settings have their references show: for a heart that reads Grist's rows itself. */
  shows: RefShown
}

export const Frame = createContext<FrameValue | null>(null)
