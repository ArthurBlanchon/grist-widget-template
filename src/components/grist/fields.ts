import type { GristColumnInfo, GristInputIssue } from "grist-widget-sdk"

/** How a column is edited in the form. */
export type FieldKind = "text" | "longText" | "number" | "int" | "bool" | "date" | "datetime" | "choice" | "choiceList" | "ref" | "refList" | "files" | "readonly"

export type Field = {
  colId: string
  label: string
  type: string
  /** The column's settings: typed text is read with its currency and date format (`parseGristInput`). */
  widgetOptions?: GristColumnInfo["widgetOptions"]
  kind: FieldKind
  choices: string[]
  /** Ref, RefList: the referenced table, and the column its cells show. Attachments: the files' table, and their names. */
  refTable?: string
  visibleCol?: string
  /** DateTime: the column's time zone. */
  timeZone: string
}

/** What a field holds while it is edited: text for boxes and lists, a flag, the chosen choices, or the ids of the rows or files. */
export type FormValue = string | boolean | string[]

/** What a field holds while its date box is half filled, or says a day that doesn't exist (02/31): no date, and not an empty cell. */
export const UNFINISHED = "…"

const EDITABLE: Record<string, FieldKind> = {
  Text: "text",
  Any: "text",
  Numeric: "number",
  Int: "int",
  Bool: "bool",
  Date: "date",
  DateTime: "datetime",
  Choice: "choice",
  ChoiceList: "choiceList",
  Ref: "ref",
  RefList: "refList",
  Attachments: "files",
}

export function fieldOf(col: GristColumnInfo): Field {
  const type = col.type ?? "Any"
  const [base = "Any", ...rest] = type.split(":")
  const arg = rest.join(":")
  // An empty column is a formula column with no formula: Grist makes it a data column on the first entry.
  const formula = Boolean(col.isFormula && col.formula?.trim())
  let kind = formula ? "readonly" : (EDITABLE[base] ?? "readonly")
  if (kind === "text" && col.widgetOptions?.wrap === true) kind = "longText"
  const choices = Array.isArray(col.widgetOptions?.choices) ? col.widgetOptions.choices.filter((c): c is string => typeof c === "string") : []
  return {
    colId: col.colId,
    label: col.label?.trim() || col.colId,
    type,
    widgetOptions: col.widgetOptions,
    kind,
    choices,
    refTable: base === "Ref" || base === "RefList" ? arg : base === "Attachments" ? "_grist_Attachments" : undefined,
    visibleCol: base === "Attachments" ? "fileName" : col.visibleCol,
    timeZone: base === "DateTime" && arg ? arg : "UTC",
  }
}

/** Why a value can't be written: a key of the form's messages. */
export type InputError = Exclude<GristInputIssue, "notBool" | "unsupported">

/** A Reference or a Reference List: its control lists the rows of the table it points to. */
export const pointsToRows = (field: Pick<Field, "kind"> | undefined) => field?.kind === "ref" || field?.kind === "refList"

export const sameValue = (a: FormValue, b: FormValue) => JSON.stringify(a) === JSON.stringify(b)
