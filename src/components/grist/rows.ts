import { gristCellValue, gristInputText, type GristCell, type GristColumnInfo, type GristRow, type useGrist } from "grist-widget-sdk"

import { fieldOf, type InputError } from "@/components/grist/fields"
import { asColumn, EMPTY, formValue, toCell } from "@/components/grist/use-grist-form"

/** `instead`: the columns to use for those that the code names and the table doesn't have, `"Orders.Delivery"` by its own id. */
export type Instead = Readonly<Record<string, string>>
/** A table the rows are of; its columns by the name the code uses, each with its own id. `declared`: what the widget declares of it, and what each is mapped to. */
export type Source = { tableId: string; columns: ReadonlyMap<string, GristColumnInfo>; declared: Declared }
/** `w.mappings`: null for a column nobody mapped. */
export type Declared = Readonly<ReturnType<typeof useGrist>["mappings"]>

const OF = Symbol("table")
/** The table a row is of, for what takes any row. A copy, `{ ...row }`, keeps it. */
export const sourceOf = (row: Row): Source => row[OF]!

const FOR = Symbol("made with")
/** What a row that isn't there yet (`rowFor`) is made with; undefined for one that is. */
export const madeWith = (row: Row) => row[FOR]

/** `row.Due` is a plain value, null when there is none to compute with: `row.cells.Due` says why. */
// oxlint-disable-next-line typescript/no-explicit-any
export type Row = { id: number; cells: Readonly<Record<string, GristCell>>; [OF]?: Source; [FOR]?: Readonly<Record<string, GristCell>>; [column: string]: any }

/**
 * The columns by the name the code uses: first those the widget declares, as a
 * person mapped them, then the table's others. A declared one that nobody
 * mapped isn't there, though the table have a column of that name.
 */
export function columnsAs(tableId: string, columns: ReadonlyMap<string, GristColumnInfo>, instead: Instead, declared: Declared): Source["columns"] {
  const named = new Map<string, GristColumnInfo>()
  for (const [name, colId] of Object.entries(declared)) if (typeof colId === "string" && columns.has(colId)) named.set(name, columns.get(colId)!)
  const mapped = new Set([...named.values()].map(({ colId }) => colId))
  const names = new Map<string, string>()
  for (const [key, colId] of Object.entries(instead)) {
    const name = key.slice(tableId.length + 1)
    // Never in the place of a column that is there: it may only be hidden from someone else.
    if (key.startsWith(`${tableId}.`) && !columns.has(name) && !Object.hasOwn(declared, name)) names.set(colId, name)
  }
  for (const [colId, column] of columns) {
    const name = names.get(colId) ?? colId
    if (!mapped.has(colId) && !Object.hasOwn(declared, name)) named.set(name, column)
  }
  return named
}

/** A change shown before Grist has answered: a row's cells, or that it is gone. `made`: the row is new, under a number of its own, below 0, until the document gives it one. */
export type Held = { tableId: string; id: number; cells: Readonly<Record<string, GristCell>> | null; made?: true }

/** `missed` is told of a column the code reads that the rows don't have. */
export function rowsOf(raw: readonly GristRow[], source: Source, held: readonly Held[], missed: (name: string) => void): Row[] {
  // One column may have two names, mapped twice.
  const names = new Map<string, string[]>()
  for (const [name, { colId }] of source.columns) names.set(colId, [...(names.get(colId) ?? []), name])
  const fields = new Map([...source.columns].map(([name, column]) => [name, fieldOf(column)]))
  // Behind each row and its cells: asked only for what they don't have. A column's name begins with a capital, what a library looks for ("then", "toJSON") doesn't.
  const behind = (none?: GristCell) => new Proxy({}, { get: (_, name) => (typeof name === "string" && /^\p{Lu}/u.test(name) ? (missed(name), none) : undefined) })
  const [noValue, noCell] = [behind(), behind(EMPTY)]
  const mine = held.filter(({ tableId }) => tableId === source.tableId)
  const blank = Object.fromEntries([...source.columns.values()].map(({ colId }) => [colId, EMPTY]))
  const made = mine.filter((one) => one.made && !raw.some(({ id }) => id === one.id)).map(({ id }) => ({ id, cells: blank }))
  return [...raw, ...made].flatMap(({ id, cells: own }) => {
    const now = mine.filter((one) => one.id === id)
    if (now.some(({ cells }) => !cells)) return []
    const cells: Record<string, GristCell> = {}
    for (const [colId, cell] of Object.entries(own)) {
      for (const name of names.get(colId) ?? (Object.hasOwn(source.declared, colId) ? [] : [colId])) {
        const field = fields.get(name)
        cells[name] = field ? asColumn(field, cell) : cell
      }
    }
    for (const one of now) Object.assign(cells, one.cells)
    const values = Object.fromEntries(Object.entries(cells).map(([name, cell]) => [name, plain(cell, fields.get(name)?.type)]))
    return [{ __proto__: noValue, ...values, id, cells: { __proto__: noCell, ...cells }, [OF]: source } as unknown as Row]
  })
}

/** A day and time is on its column's clock, as Grist shows it: `"2026-01-31T14:30"`. */
export const plain = (cell: GristCell, type: string | undefined): unknown => (cell.kind === "datetime" ? gristInputText({ type: `DateTime:${cell.timezone}` }, cell.value) : gristCellValue(cell, type))

/** A row stands for a reference to it. */
const idOf = (given: unknown): unknown => (given && typeof given === "object" && "cells" in given ? (given as Row).id : given)

/** A value of the code as the cell of its column, `name`, or why it can't be. `rows`: those of the same table. */
export function cellOf({ columns }: Source, name: string, given: unknown, rows: readonly Row[]): GristCell | InputError {
  if (given && typeof given === "object" && "kind" in given) return given as GristCell
  const field = fieldOf(columns.get(name)!)
  if (field.type.startsWith("RefList:")) return { kind: "refs", value: [given ?? []].flat().map(idOf) as number[], table: field.refTable! }
  const cell = toCell(field, formValue(field, idOf(given)))
  if (typeof cell === "string" || cell.kind !== "ref") return cell
  // What it shows is known from another row that has it.
  return rows.find((row) => row[name] === cell.value && row.cells[name]?.kind === "ref")?.cells[name] ?? cell
}

const found = new WeakMap<readonly Row[], Map<string, Map<string, Row>>>()
/** The first of `rows` that holds what `like` does in these columns, but for a cell that can't be read. Each list is gone through once. */
export function holding(rows: readonly Row[], names: readonly string[], like: Readonly<Record<string, unknown>>): Row | undefined {
  const lists = found.get(rows) ?? new Map<string, Map<string, Row>>()
  found.set(rows, lists)
  const value = (row: typeof like) => JSON.stringify(names.map((name) => idOf(row[name]) ?? null))
  let list = lists.get(`${names}`)
  if (!list) {
    lists.set(`${names}`, (list = new Map()))
    for (const row of rows) if (!list.has(value(row)) && !names.some((name) => ["hidden", "error", "misfit"].includes(Object.hasOwn(row.cells, name) ? row.cells[name]!.kind : "error"))) list.set(value(row), row)
  }
  return list.get(value(like))
}

/**
 * The row that holds these cells, or an empty one that is made with them when
 * it is written. `missed` is told of a column that isn't there: without it,
 * nothing is made, nor another row taken for it.
 */
export function rowFor(source: Source, rows: readonly Row[], given: Readonly<Record<string, unknown>>, missed: (name: string) => void): Row {
  const names = Object.keys(given)
  const there = names.filter((name) => source.columns.has(name) || missed(name))
  const row = there.length === names.length ? holding(rows, names, given) : undefined
  if (row) return row
  const cells = Object.fromEntries(there.map((name) => [name, cellOf(source, name, given[name], rows)]))
  const good = there.length === names.length && !Object.values(cells).some((cell) => typeof cell === "string")
  const made = rowsOf([], source, [{ tableId: source.tableId, id: 0, cells: good ? (cells as Record<string, GristCell>) : {}, made: true }], missed)[0]!
  if (!good) return made
  made[FOR] = cells as Record<string, GristCell>
  return holding(rows, names, made) ?? made
}
