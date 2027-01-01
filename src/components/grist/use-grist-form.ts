import { useEffect, useId, useMemo, useState } from "react"

import {
  gristCellText,
  gristErrorText,
  gristInputText,
  GristWriteError,
  parseGristInput,
  readGristCell,
  useGrist,
  type GristCell,
  type GristColumnInfo,
  type GristRow,
  type GristTextColumn,
  type GristWriteCell,
} from "grist-widget-sdk"

import { fieldOf, pointsToRows, sameValue, UNFINISHED, type Field, type FormValue, type InputError } from "@/components/grist/fields"
import { LINES, type RefOption } from "@/components/grist/field"
import { useEntered } from "@/components/grist/use-entered"
import { fieldRules, formColumns, readFormFields, type CodeFields } from "@/components/grist/form-settings"

export const EMPTY: GristCell = { kind: "empty" }

/**
 * The cell as its own column reads it. A row of `w.records` may come from a
 * widget that doesn't declare the column's type: "soon" in a date is a text
 * there and, before Grist 1.7.12, a row's files are a list of numbers.
 */
export function asColumn({ type, refTable }: Field, cell: GristCell): GristCell {
  const ids = refTable && cell.kind === "list" ? cell.value.map((item) => (item.kind === "number" ? item.value : null)) : null
  return readGristCell(ids ? ["L", ...ids] : cell, type)
}

/** The cell as its control holds it. One that its column doesn't take is its text: it isn't "no", nor empty. */
export function toValue(field: Field, cell: GristCell): FormValue {
  if (cell.kind === "misfit" || cell.kind === "error") return gristCellText(cell, field)
  switch (field.kind) {
    case "bool":
      return cell.kind === "bool" && cell.value
    case "choiceList":
      return cell.kind === "list" ? cell.value.map((item) => gristCellText(item)) : []
    case "files":
    case "refList":
      return cell.kind === "refs" ? cell.value.map(String) : []
    case "ref":
      return cell.kind === "ref" ? String(cell.value) : ""
    case "number":
    case "int":
    case "date":
    case "datetime":
      // A date as a Date: the text of a year past 9999 isn't what its box takes.
      if ("value" in cell) return gristInputText(field, cell.kind === "date" ? new Date(cell.value) : cell.value)
  }
  return gristCellText(cell, field)
}

/** What a control holds as the cell to write, or why it can't be. */
export function toCell(field: Field, value: FormValue): GristCell | InputError {
  if (typeof value === "boolean") return { kind: "bool", value }
  if (value.length === 0) return EMPTY
  if (typeof value !== "string") {
    if (field.kind === "files" || field.kind === "refList") return { kind: "refs", value: value.map(Number), table: field.refTable! }
    return { kind: "list", value: value.map((choice) => ({ kind: "text", value: choice })) }
  }
  switch (field.kind) {
    case "ref":
      // Grist itself writes an empty reference as 0.
      return Number(value) === 0 ? EMPTY : { kind: "ref", value: Number(value), table: field.refTable! }
    case "number":
    case "int":
    case "date":
    case "datetime": {
      const read = parseGristInput(field, value)
      // The other issues are of a Bool, and of columns nobody types in.
      if (!read.ok) return read.issue as InputError
      if (read.value instanceof Date) return { kind: "datetime", value: read.value, timezone: field.timeZone }
      if (typeof read.value === "number") return { kind: "number", value: read.value }
      return typeof read.value === "string" ? { kind: "date", value: read.value } : EMPTY
    }
  }
  return { kind: "text", value }
}

const two = (n: number) => String(n).padStart(2, "0")

/** A value of the widget's code as a control holds it: a day as `"2026-01-31"`, a day and time as `"2026-01-31T14:30"`, on its column's clock, or a Date that says the same on this computer's. */
export function formValue(field: Field, given: unknown): FormValue {
  if (given === null || given === undefined) return field.kind === "bool" ? false : field.kind === "choiceList" || field.kind === "refList" || field.kind === "files" ? [] : ""
  if (typeof given === "boolean") return given
  // A number is written as the document reads it: 3.5 is "3,5" in French.
  if (typeof given === "number" && (field.kind === "number" || field.kind === "int")) return Number.isFinite(given) ? gristInputText(field, given) : ""
  if (given instanceof Date) {
    const day = `${given.getFullYear()}-${two(given.getMonth() + 1)}-${two(given.getDate())}`
    return field.kind === "datetime" ? `${day}T${two(given.getHours())}:${two(given.getMinutes())}` : day
  }
  return Array.isArray(given) ? given.map(String) : String(given)
}

const numberIn = (cell: GristCell) => (cell.kind === "number" ? cell.value : undefined)

const isBlank = (value: FormValue) => typeof value !== "boolean" && (typeof value === "string" ? value.trim() : value).length === 0

/** What a person typed in a field, and the cell as it was when they began: a change made since is never written over. */
type Draft = { value: FormValue; seen: GristCell }
type Drafts = Readonly<Record<string, Draft>>
const NOTHING: Drafts = {}
const NONE_GIVEN: Readonly<Record<string, GristCell>> = {}

/** A column may be named "constructor". */
const own = <T>(of: Readonly<Record<string, T>> | undefined, key: string): T | undefined => (of && Object.hasOwn(of, key) ? of[key] : undefined)
const without = <T>(of: Readonly<Record<string, T>>, key: string): Record<string, T> => Object.fromEntries(Object.entries(of).filter(([name]) => name !== key))

/** A save that didn't happen: the cells at fault, or none when Grist refused it all. */
type Failure = { form: string; reason: GristWriteError["reason"] | "rule"; message: string; cells: Readonly<Record<string, GristWriteCell>> }

/** One field, as `GristField` draws it. */
export type GristFieldState = {
  field: Field
  id: string
  /** `hidden`: the access rules hide the cell. `readOnly`: it is shown, never edited. */
  is: "edited" | "readOnly" | "hidden"
  value: FormValue
  /** The cell as Grist writes it. */
  text: string
  /** The number it holds, for a component that takes one. */
  number: number | undefined
  disabled: boolean
  required: boolean
  onChange: (value: FormValue) => void
  /** Ref, RefList: the rows it can point to, the cell's own among them. */
  options: readonly RefOption[] | undefined
  /**
   * Why it can't be written: a key of the form's words (messages.ts), or what
   * the save said. Or, on a cell left as it is, what it holds that its column
   * doesn't take ("soon" in a Date column): its control may not show it.
   */
  issue: InputError | "fillIn" | { refused: string } | { unfit: string } | null
  /** Someone else changed the cell: both values, and the person's choice. */
  conflict: { mine: GristCell; theirs: GristCell; keepMine: () => void; takeTheirs: () => void } | null
  /** A files field's own. */
  files: { key: string; arriving: boolean; onBusy: (busy: boolean) => void; onAdd: (ids: string[], held: string[]) => void }
}

/** Why the widget's own rule refuses these cells of a row, if it does: said at once, or once it has looked in the document. */
export type Refuse = (row: GristRow | "new", cells: GristRow["cells"]) => Refusal | Promise<Refusal>
type Refusal = string | false | null | undefined

export type GristForm = {
  /** The columns to draw a `GristField` for, as the widget's settings choose and order them; none until the row is read. */
  columns: readonly GristColumnInfo[]
  /** Something was changed, and isn't saved. */
  dirty: boolean
  saving: boolean
  /** Puts back what the row holds. */
  cancel: () => void
  /** For `GristField`: null for a column the form doesn't show. */
  field: (colId: string) => GristFieldState | null
  /** For `GristSave`. `save` gives the row's id, or null when nothing was written: the form says why. */
  canSave: boolean
  save: () => Promise<number | null>
  /** Grist refused the write, in its words; or, `byRule`, the widget did in its own. */
  refused: string | null
  byRule: boolean
}

/**
 * The form of a row: `"new"` for one to add, null while it isn't read. The
 * widget's settings (form-settings.tsx) choose the columns, their order, and
 * which are required or read-only. With `mapped`, the columns are those the
 * person mapped in Grist, in their order, and the settings say only the rest.
 *
 * A row left with changes keeps them until it is saved or cancelled. A field
 * nobody touched follows the row. `given`: what a new row begins with, by
 * column; what the form doesn't show of it is written too. `code`: the
 * fields the widget's code leaves out, or shows read-only. `refuse`: its own
 * rule, asked before a save.
 */
export function useGristForm(row: GristRow | "new" | null, columns: readonly GristColumnInfo[], { mapped = false, given = NONE_GIVEN, code, refuse }: { mapped?: boolean; given?: Readonly<Record<string, GristCell>>; code?: CodeFields; refuse?: Refuse } = {}): GristForm {
  const w = useGrist()
  const formId = useId()
  const settings = useMemo(() => readFormFields(w.widgetOptions, code), [w.widgetOptions, code])
  const fields = useMemo(() => {
    const shown = mapped ? columns : formColumns(new Map(columns.map((column) => [column.colId, column])), settings)
    return new Map(shown.map((column) => [column.colId, { column, field: { ...fieldOf(column), shows: column.shows } }]))
  }, [columns, mapped, settings])
  const refs = useRefOptions([...fields.values()].flatMap(({ column, field }) => (pointsToRows(field) ? [column] : [])))

  const [drafts, setDrafts] = useState<Readonly<Record<string, Drafts>>>({})
  // How many times each files field has files on their way (a row left and come back to draws it again: it can send more meanwhile),
  // and how many times a row's changes were cancelled: files still on their way then join nothing.
  const [busy, setBusy] = useState<Readonly<Record<string, number>>>({})
  const [dropped, setDropped] = useState<Readonly<Record<string, number>>>({})
  // What cells hold that `row` doesn't say yet: just saved, or a colleague's, told by a save refused.
  const [ahead, setAhead] = useState<{ row: GristRow; cells: GristRow["cells"] } | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  // The rows being saved: another one is free meanwhile.
  const [saving, setSaving] = useState<Readonly<Record<string, true>>>({})
  // The form whose required fields were asked for: Save was pressed without them.
  const [asked, setAsked] = useState<string | null>(null)

  const nameOf = (id: number | string) => `${id}#${dropped[id] ?? 0}`
  const rowKey = row === "new" ? row : (row?.id ?? "")
  const name = nameOf(rowKey)
  const idOf = (colId: string) => `${formId}-${name}-${colId}`
  const draft = drafts[name] ?? NOTHING
  const failed = failure?.form === name ? failure : null
  const isSaving = name in saving
  const uploading = Object.entries(busy).some(([key, times]) => times > 0 && key.startsWith(`${name}:`))

  const cellOf = (colId: string): GristCell => (row === "new" || !row ? EMPTY : (own(ahead?.row === row ? ahead.cells : undefined, colId) ?? own(row.cells, colId) ?? EMPTY))
  const learn = (cells: GristRow["cells"]) =>
    row !== "new" && row && setAhead((was) => ({ row, cells: { ...(was?.row === row ? was.cells : {}), ...cells } }))
  const setDraft = (colId: string, next: (now: Draft | undefined) => Draft | undefined) =>
    setDrafts((all) => {
      const now = all[name] ?? NOTHING
      const then = next(own(now, colId))
      return { ...all, [name]: then ? { ...now, [colId]: then } : without(now, colId) }
    })
  const settle = (colId: string) =>
    setFailure((was) => {
      const cells = without(was?.cells ?? {}, colId)
      return was && Object.keys(cells).length ? { ...was, cells } : null
    })

  // A date half typed is in its box only: it goes with the box.
  useEffect(
    () => () => setDrafts((all) => (all[name] ? { ...all, [name]: Object.fromEntries(Object.entries(all[name]).filter(([, one]) => one.value !== UNFINISHED)) } : all)),
    [name],
  )

  const states = new Map<string, GristFieldState>()
  const changes: Record<string, { draft: Draft; cell: GristCell }> = {}
  const missing: string[] = []
  let wrong = false
  let choosing = false
  for (const [colId, { field: column }] of row ? fields : []) {
    const cell = asColumn(column, cellOf(colId))
    const { readOnly, mayRequire } = fieldRules(column, settings)
    const is = cell.kind === "hidden" ? "hidden" : readOnly ? "readOnly" : "edited"
    // A new row's field that isn't filled in here shows what it begins with.
    const text = gristCellText((is === "readOnly" && row === "new" && own(given, colId)) || cell, column)
    const begun = row === "new" && Object.hasOwn(given, colId) ? { value: toValue(column, given[colId]!), seen: EMPTY } : undefined
    const typed = is === "edited" ? (own(draft, colId) ?? begun) : undefined
    // The files a formula gives are shown as files; a text of several lines, the cell's or the person's, keeps them.
    const files = is === "readOnly" && column.refTable === "_grist_Attachments" && cell.kind !== "error" && cell.kind !== "misfit"
    const lines = column.kind === "text" && [text, typed?.value].some((held) => typeof held === "string" && LINES.test(held))
    const field: Field = files ? { ...column, kind: "files" } : lines ? { ...column, kind: "longText" } : column
    const held = toValue(field, cell)
    const value = typed?.value ?? held
    // A new row has no value of its own: whatever was drafted is written.
    const changed = typed && (row === "new" || !sameValue(value, held))
    const required = is === "edited" && mayRequire && settings.required.includes(colId)
    const written = changed ? toCell(field, value) : null
    const atFault = own(failed?.cells, colId)
    let issue: GristFieldState["issue"] = null
    if (typeof written === "string") {
      issue = written
      wrong = true
    } else if (written) changes[colId] = { draft: typed!, cell: written }
    // A field left as it was never holds back a save.
    if (required && isBlank(value) && (row === "new" || changed)) {
      missing.push(colId)
      if (typed || asked === name) issue = "fillIn"
    }
    // The cell as it is now: it may have changed again since the save.
    const theirs = failed?.reason === "conflict" && atFault && written && typeof written !== "string" ? cell : undefined
    if (theirs) choosing = true
    else if (atFault && failed?.reason === "invalid") issue ??= { refused: atFault.message }
    if (is === "edited" && !typed && (cell.kind === "misfit" || cell.kind === "error")) issue ??= { unfit: text }
    const key = `${name}:${colId}`
    states.set(colId, {
      field,
      id: idOf(colId),
      is,
      value,
      text,
      number: numberIn(typeof written === "string" ? EMPTY : (written ?? cell)),
      disabled: w.readOnly,
      required,
      options: pointsToRows(field) ? withOwn(refs[refKey(field)]?.rows, cell, field) : undefined,
      issue,
      onChange: (next) => {
        const seen = typed?.seen ?? cell
        const back = row !== "new" && sameValue(next, toValue(field, seen))
        setDraft(colId, () => (back ? undefined : { value: next, seen }))
        // A choice stays while there is one to make.
        if (atFault && (back || !theirs)) settle(colId)
      },
      conflict: theirs
        ? {
            mine: written as GristCell,
            theirs,
            keepMine: () => {
              setDraft(colId, (now) => now && { ...now, seen: theirs })
              settle(colId)
            },
            takeTheirs: () => {
              setDraft(colId, () => undefined)
              settle(colId)
            },
          }
        : null,
      files: {
        // A row's files are its own, and so are a draft's: the field starts afresh with either.
        key,
        arriving: Boolean(busy[key]),
        onBusy: (on) => setBusy((was) => ({ ...was, [key]: (was[key] ?? 0) + (on ? 1 : -1) })),
        // They join the row's list as it is then: its files may have changed meanwhile.
        onAdd: (ids, before) =>
          setDraft(colId, (now) => {
            const list = Array.isArray(now?.value) ? now.value : before
            return { value: [...list, ...ids.filter((id) => !list.includes(id))], seen: now?.seen ?? cell }
          }),
      },
    })
  }

  const dirty = wrong || Object.keys(changes).length > 0
  const canSave = (dirty || (row === "new" && Object.keys(given).length > 0)) && !wrong && !choosing && !uploading && !isSaving && !w.readOnly
  /** The person is taken to the first field that needs them: it may be out of sight. Not from another row's form. */
  const goTo = (colId: string | undefined) => document.getElementById(`${idOf(colId ?? "")}-field`)?.querySelector<HTMLElement>("input, textarea, select, button")?.focus()

  async function save(): Promise<number | null> {
    if (!canSave || !row) return null
    if (missing.length) {
      setAsked(name)
      goTo(missing[0])
      return null
    }
    const cells = Object.fromEntries(Object.entries(changes).map(([colId, change]) => [colId, change.cell]))
    const byRule = (message: string) => (setFailure({ form: name, reason: "rule", message, cells: {} }), null)
    const asking = refuse?.(row, row === "new" ? { ...given, ...cells } : cells)
    if (typeof asking === "string" && asking) return byRule(asking)
    setSaving((was) => ({ ...was, [name]: true }))
    setFailure(null)
    // The form says itself why a save fails: no alert above it.
    try {
      const why = await asking
      if (why) return byRule(why)
      let id: number
      if (row === "new") {
        const made = await w.table.create({ fields: { ...given, ...cells } }, { alert: false })
        id = (Array.isArray(made) ? made[0]! : made).id
      } else {
        id = row.id
        const seen = Object.fromEntries(Object.entries(changes).map(([colId, change]) => [colId, change.draft.seen]))
        await w.table.update({ id, fields: cells }, { seen: { id, cells: seen }, alert: false })
        learn(cells)
      }
      setAsked(null)
      setDrafts((all) => {
        // What was typed while it saved stays, for the row that was saved.
        const later = Object.entries(all[name] ?? NOTHING).filter(([colId, one]) => one !== draft[colId])
        return { ...without(all, name), [nameOf(id)]: Object.fromEntries(later.map(([colId, one]) => [colId, { ...one, seen: cells[colId] ?? one.seen }])) }
      })
      return id
    } catch (err) {
      const { reason, cells: at }: Pick<GristWriteError, "reason" | "cells"> = err instanceof GristWriteError ? err : { reason: "refused", cells: [] }
      setFailure({ form: name, reason, message: gristErrorText(err), cells: Object.fromEntries(at.map((cell) => [cell.column, cell])) })
      // What the cells hold now: a colleague's value, or that a rule hides it, and its field holds nothing back.
      learn(Object.fromEntries(at.flatMap(({ column, now }) => (now ? [[column, now]] : []))))
      goTo(at[0]?.column)
      return null
    } finally {
      setSaving((was) => without(was, name))
    }
  }

  function cancel() {
    setDropped((was) => ({ ...was, [rowKey]: (was[rowKey] ?? 0) + 1 }))
    setDrafts((all) => without(all, name))
    setFailure(null)
    setAsked(null)
  }

  return {
    columns: row ? [...fields.values()].map(({ column }) => column) : [],
    dirty,
    saving: isSaving,
    cancel,
    field: (colId) => states.get(colId) ?? null,
    canSave,
    save,
    refused: failed && !Object.keys(failed.cells).length ? failed.message : null,
    byRule: failed?.reason === "rule",
  }
}

/**
 * What a reference's column shows for its row, if it shows one: Grist may send the row's number for a
 * column that shows none, which the SDK then writes as itself, `Stages[2]`.
 */
export const shownBy = (cell: Extract<GristCell, { kind: "ref" }>, column?: GristTextColumn): GristCell | undefined =>
  gristCellText(cell, column) === gristCellText({ ...cell, shown: undefined }) ? undefined : cell.shown

/**
 * The rows read, and the cell's own as the cell names it: when it isn't one of them (they aren't read yet, or it was deleted, or is
 * hidden from this person), or has no name there: one the access rules hide in its table still shows in the rows that refer to it.
 */
export function withOwn(rows: readonly RefOption[] = [], cell: GristCell, field: GristTextColumn): readonly RefOption[] {
  if (cell.kind === "refs") {
    // Each row of a list as the cell shows it, in the cell's order: they are the first of the rows, as a single reference's is.
    const known = new Map(rows.map((row) => [row.id, row]))
    const missing = cell.value.flatMap((id, i) => {
      const listed = known.get(id)
      const own = { id, label: refLabel(id, cell.shown?.[i], field) }
      if (listed && listed.label !== `#${id}`) return []
      if (listed) known.set(id, own)
      return listed ? [] : [own]
    })
    return [...missing, ...rows.map((row) => known.get(row.id)!)]
  }
  if (cell.kind !== "ref") return rows
  const own = { id: cell.value, label: refLabel(cell.value, shownBy(cell, field), field) }
  const listed = rows.find((row) => row.id === own.id)
  if (!listed) return [own, ...rows]
  return listed.label === `#${own.id}` ? rows.map((row) => (row === listed ? own : row)) : rows
}

/** Where a reference's rows are kept: its table and the column it shows. */
export const refKey = (field: Field) => `${field.refTable}:${field.visibleCol ?? ""}`

/** A row as a reference shows it, or its number when that says nothing, or is hidden from this person. */
const refLabel = (id: number, shown: GristCell | undefined, { shows }: GristTextColumn) =>
  (shown && shown.kind !== "hidden" && gristCellText(shown, shows)) || `#${id}`

/**
 * The rows each of these Reference columns can point to, by `refKey`, named by
 * the column it shows; read again with the section's rows, when `asked`,
 * whatever it is, changes, and when the person comes back to the widget. A table that can't be read says why, and keeps the rows last read.
 */
export function useRefOptions(columns: readonly GristColumnInfo[], asked?: unknown, label = refLabel): Readonly<Record<string, { rows?: readonly RefOption[]; error?: string }>> {
  const { fetchRows, records } = useGrist()
  const [read, setRead] = useState<Readonly<Record<string, { rows?: readonly RefOption[]; error?: string }>>>({})
  const refs = new Map(columns.map((column) => [refKey(fieldOf(column)), column] as const))
  const keys = [...refs.keys()].join("|")
  const entered = useEntered()
  useEffect(() => {
    let live = true
    for (const [key, column] of refs) {
      const { refTable, visibleCol } = fieldOf(column)
      fetchRows(refTable!).then(
        (rows) => live && setRead((was) => ({ ...was, [key]: { rows: rows.map(({ id, cells }) => ({ id, label: label(id, visibleCol ? cells[visibleCol] : undefined, column) })) } })),
        (err: unknown) => live && setRead((was) => ({ ...was, [key]: { rows: was[key]?.rows, error: gristErrorText(err) } })),
      )
    }
    return () => {
      live = false
    }
    // `keys` stands for the references: read again when they or the section's rows change.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, keys, records, asked, entered])
  return read
}

/**
 * A row with all its columns, each read by its real type: Grist sends only the
 * mapped columns of a section, and the widget may not say their types. Its table is read once, not at each
 * move of the cursor, and again when the section's rows change. `columns`: as
 * they were with it, whatever is renamed in Grist meanwhile, which costs no
 * more than the row. `gone`: the table was read, and has no such row.
 */
export function useTableRow(rowId: number | null | undefined): { row: GristRow | null; columns: ReadonlyMap<string, GristColumnInfo> | null; gone: boolean; error: string | null } {
  const { fetchRows, listColumns, currentTableId: tableId, records } = useGrist()
  const [read, setRead] = useState<{ tableId: string; rows: ReadonlyMap<number, GristRow>; columns: ReadonlyMap<string, GristColumnInfo> | null; error: string | null } | null>(null)
  const wanted = typeof rowId === "number"
  useEffect(() => {
    if (!tableId || !wanted) return
    let live = true
    Promise.all([fetchRows(tableId), listColumns(tableId)]).then(
      ([rows, columns]) => live && setRead({ tableId, rows: new Map(rows.map((row) => [row.id, row])), columns: new Map(columns.map((column) => [column.colId, column])), error: null }),
      // The rows already read stay.
      (err: unknown) => live && setRead((was) => ({ ...(was?.tableId === tableId ? was : { tableId, rows: new Map(), columns: null }), error: gristErrorText(err) })),
    )
    return () => {
      live = false
    }
  }, [fetchRows, listColumns, tableId, wanted, records])
  const own = read?.tableId === tableId ? read : null
  const row = (wanted && own?.rows.get(rowId)) || null
  return { row, columns: own?.columns ?? null, gone: Boolean(wanted && own && !own.error && !row), error: own?.error ?? null }
}
