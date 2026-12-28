import { use } from "react"

import { useMessages } from "grist-widget-sdk"

import { Frame } from "@/components/grist/frame-context"
import { frameMessages } from "@/components/grist/frame-messages"
import { sourceOf, type Row } from "@/components/grist/rows"

/** The rows named at most. */
const NAMED = 5

/**
 * The rows that a total of these columns leaves out, each with why: a cell that is hidden, in error, or no number
 * ("2 boxes"), or an empty one beside another that isn't. `short`: how many, for a table's cell; their names under
 * the mouse and for a screen reader.
 */
export function NotCounted({ rows, columns, short = false }: { rows: readonly Row[]; columns: readonly string[]; short?: boolean }) {
  const { text, nameOf } = use(Frame)!
  const t = useMessages(frameMessages)
  const left = rows.flatMap((row) => {
    const kind = (column: string) => row.cells[column]?.kind ?? "empty"
    const unread = columns.find((column) => ["hidden", "error", "misfit"].includes(kind(column)))
    if (unread) return [`${nameOf(row)} (${text(row, unread)})`]
    const none = columns.find((column) => kind(column) === "empty")
    const some = columns.some((column) => kind(column) !== "empty")
    return none && some ? [`${nameOf(row)} (${t("without", { column: sourceOf(row).columns.get(none)?.label || none })})`] : []
  })
  if (!left.length) return null
  const names = left.slice(0, NAMED).join(", ")
  const said = left.length > NAMED ? t("notCountedMore", { names, n: left.length - NAMED }) : t("notCounted", { names })
  return short ? (
    <span title={said} className="text-xs text-muted-foreground">
      <span aria-hidden="true">{t("notCountedShort", { n: left.length })}</span>
      <span className="sr-only">{said}</span>
    </span>
  ) : (
    <p role="status" className="text-xs text-muted-foreground">
      {said}
    </p>
  )
}
