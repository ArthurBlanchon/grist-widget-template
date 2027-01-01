import { createContext, use, useEffect, useState } from "react"

import { useGrist, useMessages, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

import type { Field } from "@/components/grist/fields"
import { formMessages } from "@/components/grist/form-messages"
import { useEntered } from "@/components/grist/use-entered"
import type { FormItems } from "@/components/grist/settings"

/**
 * A row's form (form.tsx, record-sheet.tsx) as the widget's settings set it
 * (`formFields`, settings.ts), the same in every widget that has one: the
 * fields' order (`formOrder`), and the ones hidden from it (`formHidden`), to
 * fill in (`formRequired`) or only shown (`formReadOnly`), each a list of
 * column ids in the widget's options, saved for everyone. Hidden wins over the
 * others, and read-only over required.
 */
export type FormFields = { order: string[]; hidden: string[]; required: string[]; readOnly: string[] }

const strings = (saved: unknown): string[] => (Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : [])

/** `code`: what the widget's code says of its form (`formFields`), which the settings don't change. */
export type CodeFields = Pick<FormItems, "without" | "readOnly">

/** The same, by the columns' own ids. `columns`: by the names the code uses. */
export function codeFields({ without, readOnly }: CodeFields, columns: ReadonlyMap<string, GristColumnInfo>): CodeFields {
  const ids = (names: readonly string[] = []) => names.flatMap((name) => columns.get(name)?.colId ?? [])
  return { without: ids(without), readOnly: ids(readOnly) }
}

export function readFormFields(options: Record<string, unknown> | null, code: CodeFields = {}): FormFields {
  return {
    order: strings(options?.formOrder),
    hidden: [...strings(options?.formHidden), ...(code.without ?? [])],
    required: strings(options?.formRequired),
    readOnly: [...strings(options?.formReadOnly), ...(code.readOnly ?? [])],
  }
}

/** What the settings may say of a field: a column nobody types in is read-only whatever they hold, and a field that is read-only, or a toggle, is never required. */
export function fieldRules({ colId, kind }: Field, { readOnly: set }: FormFields): { readOnly: boolean; mayRequire: boolean } {
  const readOnly = kind === "readonly" || set.includes(colId)
  return { readOnly, mayRequire: !readOnly && kind !== "bool" }
}

/** The table's columns as the form lists them: the saved order first, then the others in the table's order. */
export function formOrder(colIds: readonly string[], order: readonly string[]): string[] {
  return [...new Set([...order.filter((c) => colIds.includes(c)), ...colIds])]
}

/** The columns the form shows, in its order. */
export function formColumns(columns: ReadonlyMap<string, GristColumnInfo>, fields: FormFields): GristColumnInfo[] {
  return formOrder([...columns.keys()], fields.order)
    .filter((colId) => !fields.hidden.includes(colId))
    .map((colId) => columns.get(colId)!)
}

/** Once `reading` is over, a column that isn't in `columns` isn't in the table; with none at all, `error` says that they couldn't be read. */
export type TableColumns = { columns: ReadonlyMap<string, GristColumnInfo>; reading: boolean; error: string | null }

type Read = { tableId: string; version: unknown; columns: ReadonlyMap<string, GristColumnInfo> }
/** The columns already read around a widget: its page begins with them (the first screen's preview, drawn anew at each choice). */
export const ReadColumns = createContext<Read | null>(null)

/**
 * The table's columns by id: their types, names and options. Read again when
 * the rows have other columns, or cells of another kind: one was renamed in
 * Grist, or given another type. And when `asked` changes, and after each write:
 * Grist gives a new column its type with its first value. And when the person
 * comes back to the widget, without `reading`: a choice may have been added in
 * Grist meanwhile, which nothing tells a widget.
 */
export function useTableColumns(listColumns: (tableId: string) => Promise<GristColumnInfo[]>, tableId: string | null | undefined, asked: unknown = 0): TableColumns {
  const version = `${asked} ${columnsIn(useGrist().records)}`
  const g = useMessages(formMessages)
  const writing = useGrist().actionStatus === "running"
  const entered = useEntered()
  const [read, setRead] = useState(use(ReadColumns))
  useEffect(() => {
    if (!tableId || writing) return
    let live = true
    // A read that fails gives none: the columns already read stay, and another table's never show. The same ones again stay the same map: nothing is computed again.
    const show = (cols: GristColumnInfo[]) =>
      live &&
      setRead((was) => {
        const stay = was?.tableId === tableId && (!cols.length || JSON.stringify([...was.columns.values()]) === JSON.stringify(cols))
        return { tableId, version, columns: stay ? was.columns : new Map(cols.map((c) => [c.colId, c])) }
      })
    listColumns(tableId).then(show, () => show([]))
    return () => {
      live = false
    }
  }, [listColumns, tableId, version, writing, entered])
  const known = read?.tableId === tableId ? read : null
  return { columns: known?.columns ?? NO_COLUMNS, reading: known?.version !== version, error: known?.columns.size === 0 ? g("noColumns") : null }
}

/** What the rows say of their columns: the ids, each with the kind of its first cell that isn't empty. The first hundred do: a cell is read when it is looked at. */
function columnsIn(rows: readonly GristRow[] | null) {
  const first = rows?.slice(0, 100) ?? []
  return Object.keys(first[0]?.cells ?? {}).map((id) => `${id} ${first.find(({ cells }) => cells[id]?.kind !== "empty")?.cells[id]?.kind}`)
}

const NO_COLUMNS: ReadonlyMap<string, GristColumnInfo> = new Map()
