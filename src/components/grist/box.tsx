import { use, useEffect, useId, useRef, useState, type KeyboardEvent } from "react"

import { gristCellText, GristWriteError, useGrist, useMessages, type GristCell } from "grist-widget-sdk"

import { cn } from "@/lib/utils"

import { CellView } from "@/components/grist/cell"
import { FieldControl } from "@/components/grist/field"
import { fieldOf, pointsToRows, sameValue, type FormValue } from "@/components/grist/fields"
import { fieldRules, readFormFields } from "@/components/grist/form-settings"
import { formMessages } from "@/components/grist/form-messages"
import { Frame } from "@/components/grist/frame-context"
import { plain, sourceOf, type Row } from "@/components/grist/rows"
import { EMPTY, refKey, toCell, toValue, withOwn } from "@/components/grist/use-grist-form"
import { useLeaving } from "@/components/grist/use-leaving"

/** What is typed over a cell, and the cell as it was when the person began. `wrong`: it wasn't saved, and the page says why, until it is typed again. `asked`: the page waits for an answer about it, and nothing is written before. `saved`: it was, and the person is still in the box. */
type Draft = { value: FormValue; seen: GristCell; wrong?: boolean; asked?: boolean; saved?: boolean }
const LISTS = ["choice", "ref"]
/** Their controls show any text. */
const WRITTEN = ["number", "int", "text", "longText", "choice"]

/**
 * A cell changed in place, by the control its column's type takes: saved when
 * it is left, at Enter, and when the pointer leaves the widget; a switch, or a
 * choice made with the mouse, at once. Escape puts back what the cell holds.
 * Never over what someone else wrote since the person began: the page asks.
 * A cell nobody can change here (a formula, one hidden, a document open
 * read-only, a field the settings or the heart say is read-only) is shown.
 * `ask` gives the question the page asks before it writes this value, if any.
 */
export function Box(props: BoxProps) {
  const { id } = props.row
  // Another row in the place of the one before, deleted or filtered out, has a box of its own: what is typed never goes to it. A row just made keeps its box as it gets its number.
  const [of, setOf] = useState({ id, nth: 0 })
  if (of.id !== id) setOf({ id, nth: of.id > 0 ? of.nth + 1 : of.nth })
  return <CellBox key={of.nth} {...props} />
}

type BoxProps = { row: Row; column: string; readOnly?: boolean; ask?: (value: unknown) => string | false | null | undefined; className?: string }

function CellBox({ row, column: name, readOnly: locked, ask, className }: BoxProps) {
  const frame = use(Frame)!
  const { readOnly, widgetOptions } = useGrist()
  const t = useMessages(formMessages)
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const source = sourceOf(row)
  const column = source.columns.get(name)
  const cell = row.cells[name] ?? EMPTY
  const field = column && { ...fieldOf(column), shows: column.shows }
  const set = readFormFields(source.tableId === frame.own ? widgetOptions : null)
  const editable = field && !locked && !readOnly && cell.kind !== "hidden" && !["readonly", "files"].includes(field.kind) && !fieldRules(field, set).readOnly

  // `now` is what the box holds at once, for what comes before the page is drawn again.
  const now = useRef<Draft | null>(null)
  const [typed, show] = useState<Draft | null>(null)
  const keep = (next: Draft | null) => {
    if (now.current?.asked && !next?.asked) frame.ask(id, null)
    else if (now.current?.wrong && !next?.wrong) frame.say(null)
    now.current = next
    show(next)
  }
  // Saved, and someone changes the cell since: theirs shows.
  const draft = typed?.saved && field && !sameValue(toValue(field, cell), toValue(field, typed.seen)) ? null : typed
  const sending = useRef<Promise<void>>(Promise.resolve())
  const byKey = useRef(false)
  const { list } = frame
  const lists = editable && pointsToRows(field) ? column : undefined
  useEffect(() => lists && list(lists), [list, lists])

  /** The cell as its box shows it: a number as its column writes it, which is read back as the same. */
  const shown = (of: GristCell) => (field!.kind === "number" || field!.kind === "int") && of.kind === "number" ? gristCellText(of, field) : toValue(field!, of)
  const isIn = () => Boolean(box.current?.contains(document.activeElement))

  /** Asked at Enter, the page's question takes the focus; answered by the keyboard, it gives it back. */
  const question = (text: string, choices: Record<string, () => void>, refused = false) =>
    frame.ask(id, {
      text,
      refused,
      focus: byKey.current && isIn(),
      choices: Object.entries(choices).map(([label, go]) => ({ label, go: (keyed) => (go(), keyed && box.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus()) })),
    })

  /** Half typed: the year 2 of a date is 2026's first figure. */
  const isBegun = () => (field?.kind === "date" || field?.kind === "datetime") && /^0/.test(String(now.current?.value))

  async function send(aloud: boolean, sure: boolean) {
    const mine = now.current
    if (!mine || !field || mine.asked) return
    // The pointer slipped out: nothing is said yet.
    if (!aloud && isBegun()) return
    const called = `${field.label} (${frame.nameOf(row)})`
    const cellNow = sameValue(mine.value, shown(mine.seen)) ? mine.seen : toCell(field, mine.value)
    const blank = mine.value === "" && set.required.includes(field.colId)
    if (typeof cellNow === "string" || blank) {
      if (!aloud) return
      keep({ ...mine, wrong: true })
      return frame.say({ text: `${called}: ${t(typeof cellNow === "string" ? cellNow : "fillIn")}`, refused: true })
    }
    if (sameValue(toValue(field, cellNow), toValue(field, mine.seen))) return isIn() ? undefined : keep(null)
    /** What is in the box by then, written over `seen`. */
    const write = (seen: GristCell) => (keep({ value: (now.current ?? mine).value, seen }), void save(true, true))
    const asked = !sure && ask?.(plain(cellNow, field.type))
    if (asked) {
      keep({ ...mine, asked: true })
      return question(asked, { [t("save")]: () => write(mine.seen), [t("cancel")]: () => keep(null) })
    }
    try {
      await frame.put({ ...row, cells: { ...row.cells, [name]: mine.seen } }, { [name]: cellNow })
      // Typed over meanwhile, it goes on from what was saved; still in the box, it stays as typed.
      if (now.current !== mine) keep(now.current && { ...now.current, seen: cellNow })
      else keep(isIn() ? { value: mine.value, seen: cellNow, saved: true } : null)
    } catch (err) {
      const theirs = err instanceof GristWriteError && err.reason === "conflict" ? err.cells[0]?.now : undefined
      if (!theirs) {
        if (now.current === mine) keep(null)
        frame.refuse(err)
        return
      }
      keep({ ...(now.current ?? mine), wrong: true, asked: true })
      const said = (one: GristCell) => ({ value: (one.kind === "bool" ? t(one.value ? "yes" : "no") : frame.text({ ...row, cells: { [name]: one } } as Row, name)) || t("none") })
      question(`${called}: ${t("changedMeanwhile")} ${t("theirs", said(theirs))} · ${t("mine", said(cellNow))}`, { [t("takeTheirs")]: () => keep(null), [t("keepMine")]: () => write(theirs) }, true)
    }
  }
  // One at a time: the next is written over what the one before has saved.
  const save = (aloud = true, sure = false) => (sending.current = sending.current.then(() => send(aloud, sure)))
  // Taken away while someone types, its row deleted or out of the filter by another's change, the box is left too; a date half typed is dropped.
  const leave = useRef(() => {})
  useEffect(() => void (leave.current = () => void save(!isBegun())))
  useEffect(() => () => leave.current(), [])
  useLeaving(() => void save(false), field && LISTS.includes(field.kind) ? undefined : draft?.value)

  if (!field) return null
  if (!editable) return <span className={className}>{cell.kind === "hidden" || cell.kind === "error" ? <span className="text-muted-foreground">{frame.text(row, name)}</span> : <CellView cell={cell} column={column} />}</span>
  const aNumber = field.kind === "number" || field.kind === "int"
  // What its column doesn't take ("soon" in a Date column) and its control can't show.
  const unfit = !draft && (cell.kind === "misfit" || cell.kind === "error") && !WRITTEN.includes(field.kind)
  return (
    <div
      ref={box}
      className={cn("min-w-0", aNumber && "[&_input]:text-right [&_input]:tabular-nums", className)}
      onPointerDownCapture={() => void (byKey.current = false)}
      onKeyDownCapture={() => void (byKey.current = true)}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Escape") keep(null)
        if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) void save()
      }}
      onBlur={(e) => !box.current?.contains(e.relatedTarget) && void save()}
      // A number is typed over, as in Grist's grid: the first click chooses it whole, the next goes where it points.
      onFocus={(e) => aNumber && (e.target as HTMLInputElement).select()}
      onMouseDown={(e) => {
        if (!aNumber || e.target === document.activeElement || !(e.target instanceof HTMLInputElement)) return
        e.preventDefault()
        e.target.focus()
      }}
    >
      <label id={`${id}-label`} htmlFor={id} className="sr-only">
        {field.label}, {frame.nameOf(row)}
      </label>
      <FieldControl
        field={field}
        value={draft?.value ?? shown(cell)}
        id={id}
        labelledBy={`${id}-label`}
        options={pointsToRows(field) ? withOwn(frame.refs[refKey(field)]?.rows, cell, field) : undefined}
        labels={{ none: t("none"), readOnly: t("readOnlyField"), add: t("addRef"), remove: (name: string) => t("removeRef", { name }) }}
        invalid={Boolean(draft?.wrong)}
        onChange={(value) => {
          // Someone else's value still waits for a choice; the heart's question is asked again of what is there now.
          const theirs = now.current?.asked && now.current.wrong
          keep({ value, seen: draft?.seen ?? cell, asked: theirs, wrong: theirs })
          if (field.kind === "bool" || (LISTS.includes(field.kind) && !byKey.current)) void save()
        }}
      />
      {unfit ? <p className="text-xs wrap-anywhere text-destructive">{frame.text(row, name)}</p> : null}
    </div>
  )
}
