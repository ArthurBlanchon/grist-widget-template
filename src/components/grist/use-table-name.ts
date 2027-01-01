import { useEffect, useState } from "react"

import { useGrist } from "grist-widget-sdk"

type Lists = Readonly<Record<string, readonly unknown[]>>

/**
 * A table's name as Grist shows it, in its list of tables and over its sections: the title of its
 * raw data section (`tables` is `_grist_Tables`, `sections` `_grist_Views_section`, a list per
 * column). Its id where it has none: "Taches" for "Tâches".
 */
export function tableName(tableId: string, tables: Lists, sections: Lists): string {
  const raw = tables.rawViewSectionRef?.[tables.tableId?.indexOf(tableId) ?? -1]
  const title = sections.title?.[sections.id?.indexOf(raw) ?? -1]
  return (typeof title === "string" && title.trim()) || tableId
}

/**
 * The name a person knows the table by, for what the page calls its rows ("Add to Projects"); its id
 * until it is read, and where it can't be (less than full access). Read again when `asked` changes:
 * Grist tells a widget nothing of a table renamed.
 */
export function useTableName(tableId: string | null, asked: unknown = 0): string {
  const { fetchRows } = useGrist()
  const [read, setRead] = useState<{ tableId: string; name: string } | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    Promise.all([fetchRows("_grist_Tables", { columnar: true }), fetchRows("_grist_Views_section", { columnar: true })]).then(
      ([tables, sections]) => live && setRead({ tableId, name: tableName(tableId, tables as Lists, sections as Lists) }),
      () => {},
    )
    return () => {
      live = false
    }
  }, [fetchRows, tableId, asked])
  return read?.tableId === tableId ? read.name : (tableId ?? "")
}
