import { useMemo, type ReactNode } from "react"

import { gristCellText, httpUrl, useMessages, type GristCell as Cell, type GristColumnInfo, type GristTextColumn } from "grist-widget-sdk"
import { SquareCheckIcon, SquareIcon } from "lucide-react"

import { choiceColors, choiceStyles, type ChoiceStyle } from "@/lib/grist/choice-colors"
import { isHyperlink, linkOf } from "@/lib/grist/links"
import { Badge } from "@/components/ui/badge"

import { messages } from "@/components/grist/messages"

/** What the person calls a toggle's two values. */
export type CellLabels = { yes: string; no: string }

/** A toggle's two names in the widget's language, for a widget that has no words of its own for them. */
export function useCellLabels(): CellLabels {
  const t = useMessages(messages)
  return useMemo(() => ({ yes: t("yes"), no: t("no") }), [t])
}

/** Nothing to show: a toggle that is off, or a hidden cell, is something. */
export const isBlank = (cell: Cell | undefined): cell is undefined | { kind: "empty" } => !cell || cell.kind === "empty"

/** A cell in one line, as Grist's grid writes it; a toggle by its two names, where the grid draws a box. */
export function cellLine(cell: Cell, column: GristTextColumn | undefined, labels: CellLabels): string {
  return cell.kind === "bool" ? (cell.value ? labels.yes : labels.no) : gristCellText(cell, column)
}

// Read once per column: a board draws the same choices on every card.
const readStyles = new WeakMap<GristColumnInfo, Map<string, ChoiceStyle>>()
/** A Choice or Choice List column's choices, in their order, each with its colours. */
export function stylesOf(column: GristColumnInfo): Map<string, ChoiceStyle> {
  let styles = readStyles.get(column)
  if (!styles) readStyles.set(column, (styles = choiceStyles(column.widgetOptions)))
  return styles
}

/**
 * A cell as Grist shows it: a toggle as a box ticked or not, a choice as a
 * badge in its colours, a link, anything else as its text in the column's
 * format; what isn't a value (hidden, an error) in a quiet colour.
 *
 * `label` is put with it, as a form's label reads (a choice's badge says
 * enough alone). A link is one the keyboard reaches, opened in a new tab;
 * inside a control that can hold nothing focusable, `onOpenLink` takes its
 * click instead.
 */
export function CellView({
  cell,
  column,
  label,
  onOpenLink,
}: {
  cell: Cell
  column: GristColumnInfo | undefined
  label?: string
  onOpenLink?: (url: string) => void
}): ReactNode {
  const labels = useCellLabels()
  if (cell.kind === "bool") return <Toggle on={cell.value} said={cellLine(cell, column, labels)} label={label} />
  const text = gristCellText(cell, column)
  if (column?.type === "Choice" && cell.kind === "text") return <Chip value={text} style={stylesOf(column).get(text)} />
  if (column?.type === "ChoiceList" && cell.kind === "list") {
    return cell.value.map((item, i) => <Chip key={i} value={gristCellText(item)} style={stylesOf(column).get(gristCellText(item))} />)
  }
  const link = linkOf(text, isHyperlink(column))
  const quiet = cell.kind === "hidden" || cell.kind === "error" || cell.kind === "pending"
  return (
    <>
      {label ? <span className="text-muted-foreground">{label}</span> : null}
      {link ? <Link link={link} onOpen={onOpenLink} /> : <span className={quiet ? "text-muted-foreground" : undefined}>{text}</span>}
    </>
  )
}

function Toggle({ on, said, label }: { on: boolean; said: string; label?: string }) {
  const Icon = on ? SquareCheckIcon : SquareIcon
  return (
    <>
      <Icon role="img" aria-hidden={false} aria-label={label ? `${label}: ${said}` : said} className="size-3.5 text-muted-foreground" />
      {label ? <span aria-hidden="true">{label}</span> : null}
    </>
  )
}

function Link({ link, onOpen }: { link: { text: string; url: string }; onOpen?: (url: string) => void }) {
  const look = "break-all text-primary underline underline-offset-2"
  if (!onOpen) {
    return (
      <a href={httpUrl(link.url)} target="_blank" rel="noopener noreferrer" title={link.url} className={look}>
        {link.text}
      </a>
    )
  }
  return (
    <span
      data-slot="cell-link"
      title={link.url}
      className={`cursor-pointer ${look}`}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(link.url)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {link.text}
    </span>
  )
}

/** A choice as a badge, in its colours from Grist when it has some. */
function Chip({ value, style }: { value: string; style: ChoiceStyle | undefined }) {
  return (
    <Badge variant="secondary" style={choiceColors(style)}>
      {value}
    </Badge>
  )
}
