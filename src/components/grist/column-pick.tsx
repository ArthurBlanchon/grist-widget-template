import { Children, Fragment, use, useCallback, useEffect, useMemo, type ReactNode } from "react"

import { useGrist, type GristCell, type GristColumnInfo } from "grist-widget-sdk"

import { useRemembered } from "@/components/grist/find"
import { useTableColumns } from "@/components/grist/form-settings"
import { Frame } from "@/components/grist/frame-context"
import type { Row } from "@/components/grist/rows"
import type { ColumnSetting } from "@/components/grist/settings"
import { cn } from "@/lib/utils"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

const parse = (saved: unknown) => (typeof saved === "string" ? saved : null)
const blank = (value: string | null) => value === null

export type ColumnPicked = {
  /** The column's id; null for none. */
  colId: string | null
  /** What it is: its label, type, choices. Undefined for none, and until the table's columns are read. */
  column: GristColumnInfo | undefined
  /** Those the menu offers. */
  columns: readonly GristColumnInfo[]
  /** The person's own choice, kept in their browser: nobody else's page changes. `null`: none. */
  pick: (colId: string | null) => void
  /** A row's cell in that column; undefined for none, and for a moment after another column is picked. */
  cellOf: (row: Row) => GristCell | undefined
}

/**
 * The column a person's menu is on, inside a `<WidgetFrame>`. `name` is the setting's key, `saved` its value
 * (`options[name]`). In order: what the person picked, kept in their browser per table; the setting saved in the
 * widget's options, everyone's start; the column the widget's declaration maps to `setting.mapped`, for a document
 * made before the setting; then none, or the first column offered where the setting has no `none`.
 */
export function useColumnPick(name: string, setting: ColumnSetting<string>, saved: string | null): ColumnPicked {
  const { own, follow, table, shows } = use(Frame)!
  const { listColumns, mappings } = useGrist()
  const { columns: read } = useTableColumns(listColumns, own || null)
  // A reference shows what the widget's settings have it show.
  const all = useMemo(() => new Map([...read].map(([id, one]) => [id, shows.column(one)])), [read, shows])
  const [mine, setMine] = useRemembered(own ? `grist-widgets${location.pathname}pick/${own}/${name}` : null, parse, blank)
  const { of, none, mapped } = setting
  const declared = mapped && typeof mappings[mapped] === "string" ? (mappings[mapped] as string) : null
  // The mapped column is always offered: a document made before the setting keeps it, whatever `of` says of it.
  const columns = useMemo(() => [...all.values()].filter((one) => one.colId === declared || (of?.(one) ?? true)), [all, of, declared])
  // One that is gone, or isn't offered any more, is passed over; before the columns are read, each is believed.
  const stands = (colId: string | null) => colId !== null && (colId === "" ? none : !all.size || columns.some((one) => one.colId === colId))
  const first = [mine, saved, declared].find(stands) ?? (none ? "" : (columns[0]?.colId ?? ""))
  const colId = first || null

  // The section's rows hold the columns it shows, or those the widget maps: any other is read from the table, whole.
  const direct = colId !== null && colId === declared
  useEffect(() => (colId && !direct && own ? follow(own) : undefined), [colId, direct, own, follow])
  const whole = colId && !direct && own ? table(own) : null
  const cells = useMemo(() => {
    const key = whole && [...whole.columns].find(([, info]) => info.colId === colId)?.[0]
    return key && whole?.rows ? new Map(whole.rows.map((row) => [row.id, row.cells[key]])) : null
  }, [whole?.rows, whole?.columns, colId]) // eslint-disable-line react-hooks/exhaustive-deps
  const cellOf = useCallback((row: Row) => (direct ? row.cells[mapped!] : cells?.get(row.id)), [direct, mapped, cells])
  const pick = useCallback((to: string | null) => setMine(to ?? ""), [setMine])
  return { colId, column: colId ? all.get(colId) : undefined, columns, pick, cellOf }
}

type ColumnPickProps = Pick<ColumnPicked, "colId" | "columns" | "pick"> & {
  /** What the menu chooses: "Group by". Read before it, or its name alone with `quiet`. */
  label: string
  /** The words of no column, "None"; without them, one is always picked. */
  none?: string
  /** No words before the menu, where there is no room: they stay its name. */
  quiet?: boolean
  className?: string
}

/**
 * Several menus under one word, the same in every widget: "Group by [Phase] / [Owner]", the first choice then what is
 * inside it (a chart's rows, a board's columns). Put `<ColumnPick quiet>` in it: each keeps its own name for a screen
 * reader. In a narrow container (`@container`), the menus alone.
 */
export function ColumnPicks({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex min-w-0 items-center gap-1 text-xs", className)}>
      <span className="shrink-0 text-muted-foreground @max-3xs:sr-only">{label}</span>
      {Children.toArray(children).map((menu, i) => (
        <Fragment key={i}>
          {i ? (
            <span aria-hidden="true" className="text-muted-foreground">
              /
            </span>
          ) : null}
          {menu}
        </Fragment>
      ))}
    </div>
  )
}

/** The menu of a picked column: small, for a header or a column's head. */
export function ColumnPick({ label, colId, columns, pick, none, quiet = false, className }: ColumnPickProps) {
  return (
    <label className={cn("flex min-w-0 items-center gap-1 text-xs", className)}>
      {/* In a narrow container (`@container`), the menu alone. */}
      <span className={cn("shrink-0 text-muted-foreground @max-3xs:sr-only", quiet && "sr-only")}>{label}</span>
      <NativeSelect className="h-6 border-transparent py-0 pr-7 pl-1 text-xs font-medium hover:border-input pointer-coarse:text-xs" title={label} value={colId ?? ""} onChange={(e) => pick(e.target.value || null)}>
        {none === undefined ? null : <NativeSelectOption value="">{none}</NativeSelectOption>}
        {columns.map((one) => (
          <NativeSelectOption key={one.colId} value={one.colId}>
            {one.label || one.colId}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  )
}
