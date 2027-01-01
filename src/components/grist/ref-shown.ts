import { useEffect, useMemo, useState } from "react"

import { useGrist, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

import { fieldOf } from "@/components/grist/fields"
import { valuesIn } from "@/components/grist/settings"
import { useEntered } from "@/components/grist/use-entered"

/** The option the settings are saved in: the column shown, by the id of the reference's column. */
export const REF_SHOWS = "refShows"

type TableRead = { rows: ReadonlyMap<number, GristRow["cells"]>; columns: ReadonlyMap<string, GristColumnInfo> }

export type RefShown = {
  /** A column as the settings have it show: `visibleCol`, and `shows`, how that column writes its cells. */
  column: (column: GristColumnInfo) => GristColumnInfo
  /** A cell of the column `colId`, a reference or a list of them, with what the settings have it show. */
  cell: (colId: string, cell: GristCell) => GristCell
  /** A row Grist sent, its cells by column id, with the same. The same row where nothing changes. */
  row: <R extends { id: number; cells: Readonly<Record<string, GristCell>> }>(row: R) => R
  /** A row as the widget maps it (`mappedRecords`), its cells by the names it declares, with the same. `mappings`: the column, or columns, under each name. */
  mapped: <R extends { id: number; cells: object }>(row: R, mappings: Readonly<Record<string, string | readonly string[] | null | undefined>>) => R
}

const AS_SENT: RefShown = { column: (column) => column, cell: (_, cell) => cell, row: (row) => row, mapped: (row) => row }
const EMPTY: GristCell = { kind: "empty" }

/** The columns the settings change, each with the table it points to and the column shown: those that are references, to a column other than their own. */
export function chosenRefs(columns: ReadonlyMap<string, GristColumnInfo>, saved: unknown): ReadonlyMap<string, { table: string; shows: string }> {
  const out = new Map<string, { table: string; shows: string }>()
  for (const [colId, shows] of Object.entries(valuesIn(saved))) {
    const column = columns.get(colId)
    const table = column && /^Ref(List)?:/.test(column.type ?? "") ? fieldOf(column).refTable : undefined
    if (table && typeof shows === "string" && shows && shows !== column!.visibleCol) out.set(colId, { table, shows })
  }
  return out
}

/** The columns and the cells as `chosen` has them, over the tables `read`. */
export function refShown(chosen: ReturnType<typeof chosenRefs>, read: Readonly<Record<string, TableRead>>): RefShown {
  const known = new Map([...chosen].filter(([, { table, shows }]) => read[table]?.columns.has(shows)))
  if (!known.size) return AS_SENT
  const cell: RefShown["cell"] = (colId, cell) => {
    const to = known.get(colId)
    if (!to) return cell
    const { rows } = read[to.table]!
    if (cell.kind === "ref") {
      const shown = rows.get(cell.value)?.[to.shows]
      return shown ? { ...cell, shown } : cell
    }
    // A list shows all of its rows or none: one that is gone is empty, as Grist has it.
    if (cell.kind === "refs" && cell.value.some((id) => rows.has(id))) return { ...cell, shown: cell.value.map((id) => rows.get(id)?.[to.shows] ?? EMPTY) }
    return cell
  }
  return {
    column: (column) => {
      const to = known.get(column.colId)
      if (!to) return column
      const { type, widgetOptions } = read[to.table]!.columns.get(to.shows)!
      return { ...column, visibleCol: to.shows, shows: widgetOptions ? { type, widgetOptions } : { type } }
    },
    cell,
    row: (row) => {
      const changed = [...known.keys()].filter((colId) => Object.hasOwn(row.cells, colId))
      return changed.length ? { ...row, cells: { ...row.cells, ...Object.fromEntries(changed.map((colId) => [colId, cell(colId, row.cells[colId]!)])) } } : row
    },
    mapped: (row, mappings) => {
      const cells = row.cells as Readonly<Record<string, GristCell | readonly GristCell[] | undefined>>
      const changed = Object.entries(mappings).flatMap(([name, to]) => {
        const held = cells[name]
        if (!held || !to || ![to].flat().some((colId) => known.has(colId))) return []
        return [[name, Array.isArray(held) ? (held as readonly GristCell[]).map((one, i) => cell((to as readonly string[])[i] ?? "", one)) : cell(to as string, held as GristCell)] as const]
      })
      return changed.length ? { ...row, cells: { ...cells, ...Object.fromEntries(changed) } } : row
    },
  }
}

/**
 * The section's table as the widget's settings have its references shown. `columns`: the table's. The tables they
 * point to are read again with the section's rows, and when the person comes back to the widget.
 */
export function useRefShown(columns: ReadonlyMap<string, GristColumnInfo>): RefShown {
  const { fetchRows, listColumns, records, widgetOptions } = useGrist()
  const saved = widgetOptions?.[REF_SHOWS]
  const chosen = useMemo(() => chosenRefs(columns, saved), [columns, saved])
  const tables = [...new Set([...chosen.values()].map(({ table }) => table))].sort().join("|")
  const entered = useEntered()
  const [read, setRead] = useState<Readonly<Record<string, TableRead>>>({})
  useEffect(() => {
    if (!tables) return
    let live = true
    for (const table of tables.split("|")) {
      // One that can't be read (the access rules, a table deleted) leaves its references as Grist sent them.
      Promise.all([fetchRows(table), listColumns(table)]).then(
        ([rows, cols]) => live && setRead((all) => ({ ...all, [table]: { rows: new Map(rows.map(({ id, cells }) => [id, cells])), columns: new Map(cols.map((one) => [one.colId, one])) } })),
        () => undefined,
      )
    }
    return () => {
      live = false
    }
  }, [tables, fetchRows, listColumns, records, entered])
  return useMemo(() => refShown(chosen, read), [chosen, read])
}
