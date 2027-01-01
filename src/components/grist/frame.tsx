import { use, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { gristCellText, gristErrorText, GristWriteError, useGrist, useMessages, useWidgetLanguage, type GristCell, type GristColumnInfo } from "grist-widget-sdk"
import { setDefaultOptions } from "date-fns"
import { fr } from "date-fns/locale/fr"
import { XIcon } from "lucide-react"

import { choiceColors } from "@/lib/grist/choice-colors"
import { stylesOf } from "@/components/grist/cell"
import { formMessages } from "@/components/grist/form-messages"
import { codeFields, useTableColumns } from "@/components/grist/form-settings"
import { Frame, type FrameValue } from "@/components/grist/frame-context"
import { frameMessages } from "@/components/grist/frame-messages"
import type { Controls, RecordSheet } from "@/components/grist/record-sheet"
import { useRefShown } from "@/components/grist/ref-shown"
import { cellOf, columnsAs, holding, madeWith, plain, rowFor, rowsOf, sourceOf, type Held, type Instead, type Row, type Source } from "@/components/grist/rows"
import type { AnySetting, FormItems, Settings, SettingsValues } from "@/components/grist/settings"
import { SettingsButton } from "@/components/grist/settings-view"
import { NewButton, WidgetHeader, WidgetNote, WidgetShell, WidgetSkeleton } from "@/components/grist/shell"
import { useCurrent } from "@/components/grist/use-current"
import { FilterBar, SearchAndFilter, useRowFind } from "@/components/grist/find"
import { findMessages } from "@/components/grist/find-messages"
import { EMPTY, useRefOptions } from "@/components/grist/use-grist-form"
import { useTableName } from "@/components/grist/use-table-name"
import { useTables } from "@/components/grist/use-tables"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

/* A Grist widget. Write its heart, title and settings; keep the rest.

The frame does the header, settings, form, saving, refusals, loading, empty, read-only, a colleague's change, renamed
columns, dark, languages. It only shows things? Delete form={RecordSheet} and the setting form, not requiredAccess: "full",
which the columns' types take.

THE HEART GETS
  rows: in Grist's order and filter. r.Price is a number, a text, true/false, a day "2026-01-31", a time
    "2026-01-31T14:30", a list of choices or files, a reference's row number; or null: empty, hidden, or not what its
    column takes ("2 boxes" in a number)
  text(r, "Price"), text(sum, "Price"): as Grist writes it, "$12.50", a reference's name. Show this, not r.Price
  style(r, "Status"), style("Open", "Status"): a choice's colours, for style={}
  columns.get("Status"): label, type, widgetOptions.choices
  tableName: "Orders", as Grist shows it. Call the rows by it, not by a word of yours
  current: the row selected, or null. select(r), or open(r) for its form too
  add({ Status: "Open" }): a new row, in its form if any; gives it once saved, or null
    add((rows) => !rows.some((o) => o.Product === 3) && { Product: 3 }): only one, though a colleague just made it.
    With a form, Save asks again, for yes or no alone: a number counted from the rows may be taken by then
  rowFor({ Person: 3, Day: 12 }): the one row with both; empty until write or <Box> makes it
  write(r, { Status: "Done", Owner: null }): never over a change since r was read: it asks. Keep r from when typing, or a drag, began
  remove(r): Grist's Undo brings it back
  say("Ana is now under Bea", { Undo: () => write(…) }): a line at the foot
FROM "@/components/grist/frame"
  <Count>{rows.length} orders</Count>, <Tools>…</Tools>: in the header, after the title; its buttons, before the settings'
  <Beside>…</Beside>: right after the title, a button that moves the view: "Today". <Lead>…</Lead>: before the title, one that closes a side
  <Box row={r} column="Price" />: a cell changed in place. readOnly, or ask={(v) => v === "Sent" && "Send it?"}
  <Thumb row={r} column="Photo" className="size-16" />: its first picture, or a place for one
  useTable("Lines"): any table, this one too, with the above, 3 s late at most. rows: null until read, then all, filter or not
  today(), now(): the document's clock
  <NotCounted rows={rows} columns={["Price", "Quantity"]} />: names those a total of Price × Quantity leaves out. short, in a table
THE SEARCH AND THE FILTERS are the frame's: in the header, a person's own, kept in their browser, on every column of the table. rows is what they let
  through, all every row, filtering whether they hold any back; the header says "3 of 12". Count and total rows, what is shown
ON <WidgetFrame>
  find={false}: no search nor filter, for a heart that isn't a list of rows
  newRow: the header's button that adds a row, in its form if any: "Add to Orders", by the table's name. newRow="New order": your words
  rowName="Full name", or (r) => …: what the form and the messages call a row, if not its first column
  refuse={(r, to, rows) => to.Boss === r.id && "Nobody is their own boss."}: your rule, for write, <Box> and the form
  controls={{ Score: ({ field, number }) => <Rating value={number ?? 0} onValueChange={field.onChange} /> }}: yours in the
    form, from number, date, option or options

YOURS TO DO
  null isn't 0: a total leaves it out. A null discount makes it unknown, unless r.cells.Discount.kind is "empty".
  Drop no row: one without a day or whose choice isn't in the list has its place.
  readOnly leaves out what changes a row, not what it said: "5 missing", on an Order button.
  A drag is the browser's, as in our Kanban: draggable, and dataTransfer.setData() in onDragStart, or no phone starts it (a
  long press). A "Move to…" list does it without a mouse.
  A click that writes, another to read the cell. Headers stay in sight. When a view or a row goes, the focus follows. It fits 320 px.
  The form allows what your code asks or forbids: formFields takes readOnly and without: ["Status"].

SETTINGS: what a person would change or keep
  choice({ label: "Group by", of: ["Status", "Client"], default: "Status" }), onOff, number, text, colour
  refs: shownRefs(): a reference shows what its column shows in Grist; here a person picks another column of its table
LOOK: the theme's colours (bg-card, var(--chart-1); text-background on red) or style()'s.
  "@/components/ui/…" is shadcn on Base UI: render={<Button />}, not asChild. lucide-react, recharts, date-fns. No other site.
  Another component: `pnpm exec shadcn add <name or address>`, or its published file in src/components/ui/. */

export { Box } from "@/components/grist/box"
export { now, today } from "@/components/grist/days"
export { NotCounted } from "@/components/grist/left-out"
export type { Row } from "@/components/grist/rows"
export { Thumb } from "@/components/grist/thumb"

type Values = Readonly<Record<string, unknown>>

export type Table = {
  /** The heart's, as the section shows them in Grist, with its filters and its order; `useTable`'s, all of them, null until they are read. A change shows before Grist has answered. */
  rows: readonly Row[] | null
  /** By the name the rows use: a column's label, type, choices. */
  columns: ReadonlyMap<string, GristColumnInfo>
  /** A cell as Grist writes it; one that is hidden or in error says so. A number of the heart's own, as this column writes its own. */
  text: (of: Row | number | null, column: string) => string
  /** The colours of a row's choice, or of a choice by its name, for `style`. */
  style: (of: Row | string, column: string) => { backgroundColor: string; color: string } | undefined
  /** The row that holds these cells, or an empty one, made with them once it is written: one row for them, however fast the clicks, and whoever else is at it. */
  rowFor: (cells: Values) => Row
  /**
   * Gives the row once it is saved, or null when it isn't. The section's opens in its form first, where there is one.
   * A function is given the rows as they are in the document at that moment, and nothing is added when it gives none. Before the form saves, it is asked again whether to add the row, not with what.
   */
  add: (values?: Values | ((rows: readonly Row[]) => Values | false | null | undefined)) => Promise<Row | null>
  /** Changes a row; done once the page shows it. Never over what someone changed since `row` was read: the page shows theirs, and offers to write this one all the same. False when it wasn't written: the page says why. */
  write: (row: Row, values: Values) => Promise<boolean>
  /** Deletes a row, and says that Grist's Undo brings it back. */
  remove: (row: Row) => Promise<boolean>
}

export type Heart<S = unknown> = Omit<Table, "rows"> & {
  /** The rows a person's search and filters let through; every row where they hold none back. */
  rows: readonly Row[]
  /** Every row of the section, whatever the person's search and filters. */
  all: readonly Row[]
  /** The person's search or filters hold rows back: an empty page says that nothing matches, not that there is nothing. */
  filtering: boolean
  options: SettingsValues<S>
  /** The section's table by the name Grist shows it under: what to call its rows by, where a word of the widget's own ("tasks") may not be theirs. */
  tableName: string
  /** The row selected in Grist; null when it goes, until a person selects another. */
  current: Row | null
  /** Selects a row in Grist: the sections that follow this one show it. */
  select: (row: Row) => void
  /** Selects it too, and opens it in its form. A row the section doesn't show (its link or its filter leaves it out), by its number and what to call it: opened, not selected. */
  open: (row: Row | { id: number; name: string }) => void
  /** A line at the foot of the page, with what can be done about it, until the next change. */
  say: (text: string, choices?: Readonly<Record<string, () => unknown>>) => void
  /** Nothing can be changed: leave out what would. */
  readOnly: boolean
}

/** What the heart counts, in the page's header: after the title, and in its place in a narrow section. */
export const Count = ({ children }: { children: ReactNode }) => {
  const { count } = use(Frame)!
  return count && createPortal(children, count)
}

/** At the very start of the header, before its title: a button that opens or closes a part of the heart. */
export const Lead = ({ children }: { children: ReactNode }) => {
  const { lead } = use(Frame)!
  return lead && createPortal(children, lead)
}

/** Right after the header's title and count: a button of the heart's that moves its view ("Today"), apart from its tools. */
export const Beside = ({ children }: { children: ReactNode }) => {
  const { beside } = use(Frame)!
  return beside && createPortal(children, beside)
}

/** Buttons of the heart's own, in the page's header. */
export const Tools = ({ children }: { children: ReactNode }) => {
  const { tools } = use(Frame)!
  return tools && createPortal(children, tools)
}

/** A table of the document, with all its rows: another, or the section's own past its filters. It follows the document by itself. */
export function useTable(tableId: string): Table {
  const { follow, table } = use(Frame)!
  useEffect(() => follow(tableId), [follow, tableId])
  return table(tableId)
}

/** What the page says at its foot, until the next change. `gone`: the row it says is deleted, until it is back. `focus`: it takes the keyboard's focus. `go` is told of an answer by the keyboard. */
export type Note = { text: string; refused?: boolean; gone?: { tableId: string; id: number }; focus?: boolean; choices?: readonly { label: string; go: (byKey: boolean) => void }[] }

const NO_ROWS: readonly Row[] = []
/** A refusal of the widget's own rule, in its own words. */
class Ruled extends Error {}

export type WidgetFrameProps<S> = {
  /** The header's title. Without one, the table's name as Grist shows it, after what the heart counts: "20 Projects". */
  title?: string
  /** The person's own search and filters, in the header: there unless `false`. */
  find?: boolean
  /** The shapes drawn while Grist is read, those of what the heart draws: lines unless said. */
  skeleton?: ComponentProps<typeof WidgetSkeleton>["shape"]
  /** The header's button that adds a row, in the form where there is one: "Add to Projects", by the table's own name, or in the words given. */
  newRow?: boolean | string
  /** Said when there is no row and the heart draws nothing. */
  empty?: string
  settings: Settings<S>
  form?: typeof RecordSheet
  /** The form's control for a column, in place of its type's. */
  controls?: Controls
  /** What a row of the section is called, by its form and the messages: a column, or a function. Its first column otherwise. */
  rowName?: string | ((row: Row) => string)
  /** Why a row of the section can't take these values, `to.Status`; an empty row when it is one to add. Asked by the heart's changes and by the form. */
  refuse?: (row: Row, to: Row, rows: readonly Row[]) => string | false | null | undefined
  heart: ComponentType<Heart<S>>
}

export function WidgetFrame<S>({ title, find = true, skeleton, newRow, empty, settings, form: Form, controls = {}, rowName, refuse: rule, heart: Heart }: WidgetFrameProps<S>) {
  const w = useGrist()
  const t = useMessages(frameMessages)
  const g = useMessages(formMessages)
  const f = useMessages(findMessages)
  // What a component writes with date-fns, a month's name, is in the widget's language.
  setDefaultOptions({ locale: useWidgetLanguage() === "fr" ? fr : undefined })
  const [note, setNote] = useState<Note | null>(null)
  const [questions, setQuestions] = useState<Readonly<Record<string, Note>>>({})
  const ask = useCallback((who: string, question: Note | null) => setQuestions((all) => Object.fromEntries([...Object.entries(all).filter(([other]) => other !== who), ...(question ? [[who, question] as const] : [])])), [])
  const [opened, setOpened] = useState<{ id: number | "new"; name: string; given?: Readonly<Record<string, GristCell>>; still?: () => Promise<unknown>; done?: (id: number | null) => void } | null>(null)
  const [count, setCount] = useState<HTMLElement | null>(null)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const [beside, setBeside] = useState<HTMLElement | null>(null)
  const [lead, setLead] = useState<HTMLElement | null>(null)
  const [held, setHeld] = useState<readonly Held[]>([])
  const { read, follow, again } = useTables()

  // Read again as the rows' own columns change, and on coming back to the widget: a choice may have been added in Grist's panel meanwhile.
  const [entered, setEntered] = useState(0)
  useEffect(() => {
    const page = document.documentElement
    const enter = (e: PointerEvent) => {
      setEntered((n) => n + 1)
      // Read, and done meanwhile: "Click Save at the top of this section". A finger enters at each touch, the one on this line too.
      if (e.pointerType === "mouse") setNote((said) => (said?.refused || said?.choices ? said : null))
      void again()
    }
    page.addEventListener("pointerenter", enter)
    return () => page.removeEventListener("pointerenter", enter)
  }, [again])
  const known = useTableColumns(w.listColumns, w.currentTableId, `${opened?.id} ${entered}`)
  const tableName = useTableName(w.currentTableId, entered)
  // Grist sends the rows of a column just renamed, or just mapped, before the page can read what it is: until then, those of before stay.
  const [sent, setSent] = useState({ records: w.records, mappings: w.mappings })
  const unread = known.reading && Object.keys(w.records?.[0]?.cells ?? {}).some((colId) => !known.columns.has(colId))
  if (!unread && (sent.records !== w.records || sent.mappings !== w.mappings)) setSent({ records: w.records, mappings: w.mappings })

  // The columns the code asked for and didn't find, "Orders.Delivery"; and those a person chose in their place.
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set())
  const miss = useCallback((tableId: string, name: string): undefined => {
    // Asked while the heart is drawn.
    queueMicrotask(() => setMissed((was) => (was.has(`${tableId}.${name}`) ? was : new Set([...was, `${tableId}.${name}`]))))
  }, [])
  const instead = (w.widgetOptions?.insteadColumns ?? NO_COLUMNS) as Instead

  const own = w.currentTableId ?? ""
  // What the table's references show: their columns' own choice in Grist, or the widget's settings' (ref-shown.ts).
  const shows = useRefShown(known.columns)
  const [main, whole] = useMemo(() => {
    const make = (tableId: string, sentRows: typeof w.records, sentColumns: Source["columns"]) => {
      const declared = tableId === own ? sent.mappings : NO_COLUMNS
      const mine = tableId === own
      const columns = mine ? new Map([...sentColumns].map(([colId, column]) => [colId, shows.column(column)])) : sentColumns
      const raw = mine && sentRows ? sentRows.map(shows.row) : sentRows
      const source: Source = { tableId, columns: columnsAs(tableId, columns, instead, declared), declared }
      // One that is declared and not mapped may be optional: read, it is empty.
      return { source, rows: raw && rowsOf(raw, source, held, (name) => Object.hasOwn(declared, name) || miss(tableId, name)) }
    }
    return [make(own, sent.records, known.columns), new Map(Object.entries(read).map(([tableId, { rows, columns }]) => [tableId, make(tableId, rows as typeof w.records, columns)]))] as const
  }, [read, own, sent, known.columns, instead, held, miss, shows])
  /** All the rows of a table, null until they are read. */
  const at = (tableId: string) => whole.get(tableId) ?? { source: { tableId, columns: new Map<string, GristColumnInfo>(), declared: NO_COLUMNS }, rows: null }
  // What a change is written over, whatever was drawn when it began: a column may have been renamed since, or another mapped.
  const present = useRef({ main, whole })
  useEffect(() => void (present.current = { main, whole }))
  /** The rows of a table that are known: the section's, where the heart asked for no more. */
  const knownOf = (tableId: string, tables = { main, whole }) => tables.whole.get(tableId)?.rows ?? (tableId === own ? tables.main.rows : null) ?? NO_ROWS
  const rows = main.rows ?? NO_ROWS
  // Those the rows have: Grist sends a section's visible columns, or those the widget maps.
  const columns = useMemo(() => {
    const has = rows[0]?.cells ?? (Object.keys(sent.mappings).length ? sent.mappings : null)
    return new Map([...main.source.columns].filter(([name]) => !has || Object.hasOwn(has, name)))
  }, [rows, main, sent.mappings])
  const [current, choose] = useCurrent(w.record?.id, w.records)
  // Grist tells of the section's changes at once: its table, read whole, follows them.
  useEffect(() => void again(own), [again, own, w.records])

  // The rows Grist sends after a write come by themselves, a moment later.
  const latest = useRef(w.records)
  const waiting = useRef<(() => void)[]>([])
  useEffect(() => {
    latest.current = w.records
    for (const go of waiting.current.splice(0)) go()
  }, [w.records])
  const shown = async ({ tableId, id, made }: Held, before: typeof w.records) => {
    // None come for another table, nor for a row that the section leaves out.
    const here = tableId === own && (made || before?.some((row) => row.id === id))
    const sent = here && latest.current === before && new Promise<void>((go) => (waiting.current.push(go), setTimeout(go, 1000)))
    await Promise.all([again(), sent])
  }

  const text = (row: Row, column: string) => {
    const cell = row.cells[column]
    // Where Grist writes CENSORED, #TypeError, and [Blank].
    if (cell?.kind === "hidden" || cell?.kind === "error") return t(cell.kind)
    if (cell?.kind === "ref" && cell.shown && !gristCellText(cell.shown).trim()) return t("nameless")
    return cell ? gristCellText(cell, sourceOf(row).columns.get(column)) : ""
  }
  const nameOf = (row: Row) => {
    const { tableId, columns } = sourceOf(row)
    const mine = tableId === own
    const names = [...(mine && typeof rowName === "string" ? [rowName] : []), ...columns.keys()]
    const read = names.filter((column) => Object.hasOwn(row.cells, column) && !["hidden", "error"].includes(row.cells[column]!.kind)).map((column) => text(row, column).trim())
    return (mine && typeof rowName === "function" && rowName(row).trim()) || read.filter(Boolean).slice(0, mine ? 1 : 2).join(", ") || t("untitled")
  }

  const ops = (tableId: string) => (tableId === own ? w.table : w.getTable(tableId))
  const idOf = ({ columns }: Source, name: string) => columns.get(name)?.colId ?? name
  /** The columns of a row's table as they are now. One that has lost its name since keeps the id it had. */
  const sourceNow = (row: Row): Source => {
    const was = sourceOf(row)
    const { source } = (was.tableId === own ? present.current.main : present.current.whole.get(was.tableId)) ?? { source: was }
    return { ...source, columns: new Map([...was.columns, ...source.columns]) }
  }
  /** The values given as cells, by name; one its column doesn't take is refused here, in the words of a form. A column that is gone is left out, and the page says so. */
  const cellsOf = (source: Source, given: Values) =>
    Object.fromEntries(
      Object.entries(given).flatMap(([name, value]) => {
        if (!source.columns.has(name)) return miss(source.tableId, name) ?? []
        const cell = cellOf(source, name, value, knownOf(source.tableId, present.current))
        if (typeof cell === "string") throw new GristWriteError("invalid", [{ rowId: null, column: source.columns.get(name)!.label || name, message: g(cell) }])
        return [[name, cell as GristCell]]
      }),
    )
  const byId = (source: Source, cells: Readonly<Record<string, GristCell>>) => Object.fromEntries(Object.entries(cells).map(([name, cell]) => [idOf(source, name), cell]))

  // One change after another, each shown before the next is written: over what the one before has left.
  const turn = useRef<Promise<unknown>>(Promise.resolve())
  const inTurn = <T,>(doIt: () => Promise<T>): Promise<T> => {
    const done = turn.current.then(doIt)
    turn.current = done.catch(() => {})
    return done
  }
  /** Shown at once, and until the document's own rows say it, or Grist refuses it. `doIt` gives null when there was nothing to write: no rows come. */
  async function hold<T>(one: Held, doIt: () => Promise<T>): Promise<T> {
    setHeld((all) => [...all, one])
    try {
      return await inTurn(async () => {
        const before = latest.current
        const done = await doIt()
        if (done !== null) await shown(one, before)
        return done
      })
    } catch (err) {
      // What someone else wrote, for the rest of the page too.
      await again()
      throw err
    } finally {
      setHeld((all) => all.filter((other) => other !== one))
    }
  }
  // A new row's number, or the promise of it, by the one it is shown under meanwhile.
  const numbers = useRef(new Map<number, number | Promise<number>>())
  const numberOf = (row: Row) => numbers.current.get(row.id) ?? row.id
  /** Shows a new row at once. `doIt` gives its number. */
  const make = ({ tableId }: Source, cells: Readonly<Record<string, GristCell>>, doIt: () => Promise<number>) => {
    const meanwhile = -1 - numbers.current.size
    const made = hold({ tableId, id: meanwhile, cells, made: true }, async () => {
      const id = await doIt()
      numbers.current.set(meanwhile, id)
      // The same object, which `hold` takes away.
      setHeld((all) => all.map((one) => (one.id === meanwhile ? Object.assign(one, { id }) : one)))
      return id
    })
    numbers.current.set(meanwhile, made)
    return made
  }
  const create = (source: Source, cells: Readonly<Record<string, GristCell>>) => ops(source.tableId).create({ fields: byId(source, cells) }, { alert: false }).then((made) => [made].flat()[0]!.id)
  /** A row of the section from its cells, by their own column's id. */
  const rowAs = (id: number, cells: Readonly<Record<string, GristCell>>, source = main.source) => rowsOf([{ id, cells }], source, [], () => {})[0]!
  const none = () => rowFor(main.source, NO_ROWS, {}, () => {})
  /** Asks the widget's own rule, before a change of the heart's. */
  const allow = (row: Row, cells: Readonly<Record<string, GristCell>>) => {
    const source = sourceNow(row)
    const why = source.tableId === own && rule?.(row, rowAs(0, byId(source, cells), source), knownOf(own, present.current))
    if (why) throw new Ruled(why)
  }
  // What the document has in place of a cell the page wrote: what was there, where Grist refused it, or what a formula of its column made of it.
  const left = useRef(new WeakMap<GristCell, GristCell>())
  const put: FrameValue["put"] = async (row, given) => {
    const source = sourceNow(row)
    const { tableId } = source
    allow(row, given)
    // The page's own: a row shown before Grist answers holds these very ones, not someone else's.
    const cells = Object.fromEntries(Object.entries(given).map(([name, cell]) => [name, { ...cell }]))
    const update = async (id: number) => {
      const seen = Object.fromEntries(Object.keys(cells).map((name) => [idOf(source, name), left.current.get(row.cells[name]!) ?? row.cells[name] ?? EMPTY]))
      const held = (cell: GristCell, name: string) => JSON.stringify([cell.kind, plain(cell, source.columns.get(name)?.type)])
      if (Object.entries(cells).every(([name, cell]) => held(cell, name) === held(seen[idOf(source, name)]!, name))) return null
      let now: Readonly<Record<string, GristCell>> = seen
      try {
        await ops(tableId).update({ id, fields: byId(source, cells) }, { seen: { id, cells: seen }, alert: false })
        const cleaned = Object.keys(cells).some((name) => source.columns.get(name)?.formula)
        now = (cleaned && (await w.fetchRows(tableId === own ? null : tableId).catch(() => null))?.find((one) => one.id === id)?.cells) || {}
      } finally {
        for (const [name, cell] of Object.entries(cells)) left.current.set(cell, now[idOf(source, name)] ?? cell)
      }
      return id
    }
    const like = madeWith(row)
    // It may be there since, or on its way.
    const there = like ? holding(knownOf(tableId, present.current), Object.keys(like), row) : row
    if (there) {
      const id = numberOf(there)
      return hold({ tableId, id: typeof id === "number" ? id : there.id, cells }, async () => update(await id))
    }
    // Grist's own way, `upsert`, is refused as soon as a rule hides a cell of the table: the row is looked for, then made.
    return make(source, { ...like, ...cells }, async () => {
      const find = async () => holding(rowsOf((await w.fetchRows(tableId)).sort((a, b) => a.id - b.id), source, [], () => {}), Object.keys(like!), row)?.id
      const id = await find()
      if (id) return (await update(id)) ?? id
      const mine = await create(source, { ...like, ...cells })
      const first = await find()
      if (!first || first === mine) return mine
      // Someone else made it at the same moment: theirs came first, and stays.
      await ops(tableId).destroy(mine, { alert: false })
      return (await update(first)) ?? first
    })
  }
  /** `gone`, the form's, is told as soon as Grist has deleted it. Until then the row stays: refused, the focus goes back to it. */
  const take = async (row: Row, name: string, gone?: () => void) => {
    const { tableId } = sourceOf(row)
    const id = await numberOf(row)
    await hold({ tableId, id, cells: gone ? {} : null }, () => ops(tableId).destroy(id, { alert: false }).then(gone))
    setNote({ text: t("deleted", { name }), gone: { tableId, id } })
  }

  // A document open read-only says it once, at the top.
  const refuse = (err: unknown) => setNote(/^No write access/.test(String((err as Error)?.message)) ? null : { text: err instanceof Ruled ? err.message : t("notSaved", { error: gristErrorText(err) }), refused: true })
  async function change<T>(doIt: () => Promise<T>): Promise<T | null> {
    setNote(null)
    try {
      return await doIt()
    } catch (err) {
      refuse(err)
      return null
    }
  }
  /** A row just written, as the document has it, whatever the section shows. */
  const written = async (source: Source, id: number) => rowsOf([(await w.fetchRows(source.tableId)).find((one) => one.id === id) ?? { id, cells: {} }], source, [], () => {})[0]!
  const add = ({ ...source }: Source, given: Parameters<Table["add"]>[0] = {}) =>
    change(async () => {
      // A new row's values may name a column the widget doesn't map, by its own id: one a person picked (column-pick.tsx).
      if (source.tableId === own) source.columns = new Map([...known.columns, ...source.columns])
      const decide = async () => (typeof given === "function" ? given(rowsOf(await w.fetchRows(source.tableId), source, [], () => {})) : given)
      const checked = (values: Values) => {
        const cells = cellsOf(source, values)
        if (source.tableId === own) allow(none(), cells)
        return cells
      }
      let id: number | null
      if (Form && source.tableId === own) {
        const values = await decide()
        // The form asks the rule itself, and once more whether to add it: a colleague may have, while it was filled in.
        id = values ? await new Promise<number | null>((done) => setOpened({ id: "new", name: t("newRow"), given: byId(source, cellsOf(source, values)), still: decide, done })) : null
      } else if (typeof given !== "function") {
        const cells = checked(given)
        id = await make(source, cells, () => create(source, cells))
      } else {
        // Read, decided and made in one turn: the second of two clicks is given the first one's row.
        id = await inTurn(async () => {
          const values = await decide()
          return values ? create(source, checked(values)) : null
        })
        // Made or not, the page shows what it was decided on.
        await again()
      }
      return id && written(source, id)
    }).then((row) => row || null)
  const select = (row: Row) => {
    const mine = sourceOf(row).tableId === own
    setNote(mine ? null : { text: t("otherTable"), refused: true })
    const id = mine && numberOf(row)
    // One that isn't there yet can't be selected.
    if (id) void Promise.resolve(id).then(goTo, () => {})
    return id
  }
  const goTo = (id: number) => {
    choose(id)
    void w.setCursorPosition({ rowId: id })
  }
  const open: Heart["open"] = (row) => {
    if (!("cells" in row)) {
      setNote(null)
      if (Form) setOpened(row)
      return
    }
    const id = select(row)
    const like = madeWith(row)
    if (id && Form) void Promise.resolve(id).then((id) => setOpened({ id, name: nameOf(row) }), () => {})
    else if (id === 0 && like)
      void change(async () => {
        const there = (now: readonly Row[]) => holding(now, Object.keys(like), row)
        // Someone has made it since, or the section's filter hides it.
        const made = there(rowsOf(await w.fetchRows(own), main.source, [], () => {}))
        if (made && Form) setOpened({ id: made.id, name: nameOf(made) })
        else if (!made) void add(main.source, (now) => !there(now) && like)
      })
  }
  const close = (id: number | null) => {
    opened?.done?.(id)
    setOpened(null)
  }
  const say: Heart["say"] = (text, choices) => setNote({ text, choices: choices && Object.entries(choices).map(([label, go]) => ({ label, go: () => void go() })) })
  /** `put`, for the heart. Refused because someone changed the row, the page shows theirs, and one click writes the heart's all the same: over what they wrote, never over a newer. */
  const putOrAsk: FrameValue["putOrAsk"] = async (row, cells) => {
    try {
      await put(row, cells)
      return true
    } catch (err) {
      if (!(err instanceof GristWriteError) || err.reason !== "conflict") throw err
      const theirs = new Map(err.cells.map(({ column, now }) => [column, now!]))
      const seen = Object.entries(row.cells).map(([name, cell]) => [name, theirs.get(idOf(sourceNow(row), name)) ?? cell])
      const again = () => void change(() => putOrAsk({ ...row, cells: Object.fromEntries(seen) }, cells))
      setNote({ text: t("changed", { name: nameOf(row) }), refused: true, choices: [{ label: g("keepMine"), go: again }] })
      return false
    }
  }
  const tableOf = ({ source, rows }: { source: Source; rows: readonly Row[] | null }): Table => ({
    rows,
    columns: source.columns,
    text: (of, column) => {
      if (typeof of === "object") return of ? text(of, column) : ""
      return Number.isFinite(of) ? gristCellText({ kind: "number", value: of }, source.columns.get(column) ?? miss(source.tableId, column)) : ""
    },
    style: (of, column) => {
      const cell = typeof of === "string" ? { kind: "text", value: of } : of.cells[column]
      const info = (typeof of === "string" ? source : sourceOf(of)).columns.get(column)
      return info && cell?.kind === "text" ? choiceColors(stylesOf(info).get(String(cell.value))) : undefined
    },
    rowFor: (cells) => rowFor(source, rows ?? NO_ROWS, cells, (name) => miss(source.tableId, name)),
    add: (given) => add(source, given),
    write: (row, given) =>
      change(async () => {
        const cells = cellsOf(sourceNow(row), given)
        if (Object.keys(cells).length < Object.keys(given).length || !(row.id || madeWith(row))) return false
        return putOrAsk(row, cells)
      }).then(Boolean),
    remove: (row) => change(async () => Boolean(row.id) && (await take(row, nameOf(row)), true)).then(Boolean),
  })

  // The lists a Box chooses a reference in: each table is read once for all of them, and again as those the heart follows change: it may have added the row to choose.
  const [lists, setLists] = useState<readonly GristColumnInfo[]>([])
  const refs = useRefOptions(lists, useMemo(() => [entered, read], [entered, read]))
  const list = useCallback((column: GristColumnInfo) => setLists((all) => (all.some((one) => one.colId === column.colId && one.type === column.type && one.visibleCol === column.visibleCol) ? all : [...all.filter((one) => one.colId !== column.colId), column])), [])

  const absent = [...missed].flatMap((key) => {
    const [tableId, name] = [key.slice(0, key.lastIndexOf(".")), key.slice(key.lastIndexOf(".") + 1)]
    const { source, rows } = tableId === own ? main : at(tableId)
    return source.columns.size && (!source.columns.has(name) || (rows?.length && !(name in rows[0]!.cells))) ? [{ key, name, tableId, columns: source.columns, declared: Object.hasOwn(source.declared, name) }] : []
  })
  const code = useMemo(() => {
    const form = Object.values(settings.all as Readonly<Record<string, AnySetting<string>>>).find((one) => one.kind === "list" && typeof one.items === "object")
    return form && codeFields((form as { items: FormItems }).items, main.source.columns)
  }, [settings, main.source.columns])
  const openedRow = opened && rows.find((row) => row.id === opened.id)
  // Grist's Undo brought it back.
  const told = note?.gone && knownOf(note.gone.tableId).some(({ id }) => id === note.gone!.id) ? null : note
  // The message lies over the foot of the heart, which keeps the room from then on: as it comes and goes, no row moves from under a click.
  const [roomy, setRoomy] = useState(false)
  if (told && !roomy) setRoomy(true)
  const mine = tableOf(main)
  // The person's own search and filters, every widget's: the heart is given the rows they let through.
  // A widget that maps its columns is sent those alone: the search and the filters take the table's others (who it is assigned to) from the table, read whole.
  const mapped = Object.keys(sent.mappings).length > 0
  useEffect(() => (find && mapped && own ? follow(own) : undefined), [find, mapped, own, follow])
  const allRows = (find && mapped && whole.get(own)?.rows) || null
  const wholeById = useMemo(() => allRows && new Map(allRows.map((row) => [row.id, row])), [allRows])
  // What the section sent of a row comes first; one just added isn't in the table read yet.
  const from = useCallback((row: Row, column: string) => (Object.hasOwn(row.cells, column) ? row : (wholeById?.get(row.id) ?? row)), [wholeById])
  const { rows: kept, ...found } = useRowFind({ rows, columns: allRows ? whole.get(own)!.source.columns : columns, text: (row, column) => mine.text(from(row, column), column), from })
  const [through, filtering] = find ? [kept, found.found.filtering] : [rows, false]
  return (
    <Frame value={{ count, tools, beside, lead, follow, table: (tableId) => tableOf(at(tableId)), own, text, nameOf, put, putOrAsk, say: setNote, ask, refuse, list, refs, shows }}>
      <WidgetShell bare className="text-sm" aria-busy={(!w.records || !main.source.columns.size) && !known.error}>
        <WidgetHeader title={title ?? tableName} countFirst={title === undefined} countRef={setCount} besideRef={setBeside} leadRef={setLead} count={filtering ? f("shownOf", { shown: through.length, n: rows.length }) : null}>
          {find ? <SearchAndFilter {...found} /> : null}
          <div ref={setTools} className="contents" />
          {newRow && !w.readOnly && w.records && main.source.columns.size ? <NewButton onClick={() => void tableOf(main).add()}>{newRow === true ? t("addTo", { table: tableName }) : newRow}</NewButton> : null}
          {Object.keys(settings.all as object).length || Object.keys(instead).length ? <SettingsButton /> : null}
        </WidgetHeader>
        {find ? <FilterBar {...found} className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-3 py-2" /> : null}
        {known.error ? (
          <WidgetNote role="alert">{known.error}</WidgetNote>
        ) : !w.records || !main.source.columns.size ? (
          <WidgetSkeleton shape={skeleton} />
        ) : (
          <div className="relative flex min-h-0 flex-1 flex-col">
            {/* A heart that draws nothing without rows leaves the words; one that has its own way to begin, a calendar, takes the room. */}
            <div className={cn("peer relative flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 empty:hidden", roomy && "pb-20")} onPointerDownCapture={() => note?.refused && !note.choices && setNote(null)}>
              <Heart {...mine} rows={through} all={rows} filtering={filtering} columns={columns} options={settings.read(w.widgetOptions)} tableName={tableName} current={rows.find((row) => row.id === current) ?? null} select={select} open={open} say={say} readOnly={w.readOnly} />
            </div>
            {through.length ? null : <p className="m-auto hidden max-w-sm p-3 text-center text-muted-foreground peer-empty:block">{filtering ? f("noMatch") : (empty ?? t("empty"))}</p>}
            {told ? (
              <Foot {...told} className="absolute inset-x-0 bottom-0 z-20 bg-background" choices={told.choices?.map(({ label, go }) => ({ label, go: (byKey) => (setNote(null), go(byKey)) }))}>
                <Button variant="ghost" size="icon-sm" aria-label={t("close")} onClick={() => setNote(null)}>
                  <XIcon />
                </Button>
              </Foot>
            ) : null}
          </div>
        )}
        {Object.entries(read).map(([table, { error }]) => error && <Foot key={table} refused text={t("tableUnread", { table, error })} />)}
        {absent.map(({ key, name, tableId, columns, declared }) => (
          <Foot key={key} refused text={declared ? t("notMapped", { name }) : columns.has(name) ? t("notShown", { name }) : t("noColumn", { name, table: tableId })}>
            {w.readOnly || declared || columns.has(name) ? null : (
              <div className="w-56">
                <NativeSelect aria-label={t("useInstead", { name })} value="" onChange={(e) => void w.patchWidgetOptions({ insteadColumns: { ...instead, [key]: e.target.value } }).then(() => setNote({ text: t("keepColumn") }), refuse)}>
                  <NativeSelectOption value="">{t("pick")}</NativeSelectOption>
                  {[...columns.values()].map(({ colId, label }) => (
                    <NativeSelectOption key={colId} value={colId}>
                      {label || colId}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
          </Foot>
        ))}
        {Object.entries(questions).map(([who, question]) => (
          <Foot key={who} {...question} />
        ))}
        {Form && opened ? (
          <Form
            key={opened.id}
            rowId={opened.id}
            given={opened.given}
            code={code}
            title={opened.name}
            columns={known}
            onClose={() => close(null)}
            onSaved={(id) => {
              if (opened.id === "new") goTo(id)
              close(id)
            }}
            // A row that the section doesn't show any more can still be deleted.
            onDelete={(name) => new Promise<void>((gone, refused) => void take(openedRow || rowAs(opened.id as number, {}), name, gone).catch(refused))}
            refuse={(row, cells) => rule?.(row === "new" ? none() : rowAs(row.id, row.cells), rowAs(0, cells), knownOf(own)) || opened.still?.().then((yes) => !yes && t("tooLate"))}
            controls={Object.fromEntries(Object.entries(controls).map(([name, control]) => [idOf(main.source, name), control]))}
            t={t}
          />
        ) : null}
      </WidgetShell>
    </Frame>
  )
}

const NO_COLUMNS: Instead = {}

/** A line at the foot of the page. */
function Foot({ text, refused = false, focus = false, choices = [], className, children }: Note & { className?: string; children?: ReactNode }) {
  const line = useRef<HTMLDivElement>(null)
  useEffect(() => void (focus && line.current?.focus()), [focus])
  return (
    <div ref={line} tabIndex={focus ? -1 : undefined} role={refused ? "alert" : "status"} className={cn("flex shrink-0 flex-wrap items-center gap-2 border-t px-3 py-2", className)}>
      <p className={cn("min-w-48 flex-1", refused && "text-destructive")}>{text}</p>
      {/* Together: under the text, where there is no room beside it. */}
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {choices.map(({ label, go }) => (
          <Button key={label} variant="outline" size="sm" onClick={(e) => go(e.detail === 0)}>
            {label}
          </Button>
        ))}
        {children}
      </div>
    </div>
  )
}
