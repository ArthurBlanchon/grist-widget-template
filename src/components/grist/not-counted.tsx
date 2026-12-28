import { defineMessages } from "@/lib/grist/i18n"
import { gristCellText, useMessages, type GristCell } from "grist-widget-sdk"

export const notCountedMessages = defineMessages({
  en: { notCounted: { one: "Not counted, {n} cell without a number: {cells}", other: "Not counted, {n} cells without a number: {cells}" } },
  fr: { notCounted: { one: "Non comptée, {n} cellule sans nombre : {cells}", other: "Non comptées, {n} cellules sans nombre : {cells}" } },
})

/** The different texts named at most: a column in error can hold one per row. */
const NAMED = 3

/** What Grist shows for cells, each text once. */
export function textsOf(cells: readonly GristCell[]): string {
  const texts = [...new Set(cells.map((cell) => gristCellText(cell)))]
  return texts.slice(0, NAMED).join(", ") + (texts.length > NAMED ? "…" : "")
}

export function NotCounted({ cells }: { cells: readonly GristCell[] }) {
  const t = useMessages(notCountedMessages)
  const left = cells.filter((cell) => cell.kind !== "number" && cell.kind !== "empty")
  if (!left.length) return null
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {t("notCounted", { n: left.length, cells: textsOf(left) })}
    </p>
  )
}
