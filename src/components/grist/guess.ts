import { gristCellText, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

/** Lower case, no accents, "dateDebut" and "Date_debut" cut into words. */
export const cut = (text: string) =>
  text.replace(/([a-z])([A-Z])/g, "$1 $2").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** The words without their plural. */
const words = (text = "") => cut(text).map((word) => word.replace(/s$/, ""))
export const list = (names: string) => new Set(words(names))

const NAMES = list("titre title nom name intitule libelle label objet sujet subject tache task")
const ALSO_NAMES = list("projet project action description question evenement event produit product")
export const CODES = list("id cle key code ref reference")
export const NOT_NAMES = list("url lien link mail email courriel adresse address telephone phone prenom first commentaire comment note par by couleur color statut status etat")
export const STATUS = list("statut status etat etape stage phase avancement progress situation suivi")

type Value = string | number | boolean
function plain(cell: GristCell | undefined): Value | null {
  switch (cell?.kind) {
    case "text":
    case "number":
    case "bool":
    case "date":
      return cell.value
    case "datetime":
      return cell.value.toISOString()
    case "ref":
      return cell.shown ? gristCellText(cell.shown) : null
    default:
      return null
  }
}

export type Table = { name: string; columns: readonly GristColumnInfo[]; rows: readonly GristRow[] }

/** A column as the guess weighs it. */
export type Read = {
  id: string
  /** Its place in the table: the first of two alike wins. */
  at: number
  /** Its cells that hold something, as values, as texts, and each text once. */
  cells: Value[]
  texts: string[]
  kinds: string[]
  /** The share of rows where it holds something. */
  filled: number
  /** Its type without its parameters. */
  type: string
  formula: boolean | undefined
  choices: string[] | undefined
  /** The words of its title and of its id. */
  words: string[]
  /** Its title says the table's name: "Projet" in "Projets". */
  own: boolean
  /** It holds nothing but text. */
  text: boolean
  /** The same values come back. */
  repeats: boolean
}

export function readTable({ name, columns, rows }: Table): Read[] {
  const start = (word: string) => word.slice(0, 5)
  const table = words(name).filter((word) => word.length > 3).map(start)
  return columns.map((c, at) => {
    const cells = rows.map((row) => plain(row.cells[c.colId])).filter((value) => value !== null && value !== "") as Value[]
    const texts = cells.map(String)
    const kinds = [...new Set(texts)]
    const title = words(c.label)
    return {
      id: c.colId,
      at,
      cells,
      texts,
      kinds,
      filled: cells.length / Math.max(1, rows.length),
      type: c.type?.split(":")[0] ?? "Any",
      formula: c.isFormula,
      choices: c.widgetOptions?.choices as string[] | undefined,
      words: title.concat(words(c.colId)),
      own: title.some((word) => table.includes(start(word))),
      text: cells.length > 0 && cells.every((value) => typeof value === "string"),
      repeats: kinds.length <= texts.length * 0.7,
    }
  })
}

export const named = (column: Read, names: ReadonlySet<string>) => column.words.some((word) => names.has(word))

/** The one that scores most, or none when none scores. */
export function best<T>(all: readonly T[], score: (one: T) => number): T | undefined {
  return all.map((one) => [score(one), one] as const).filter(([points]) => points > 0).sort(([a], [b]) => b - a)[0]?.[1]
}

/** The text that names a row: called a name, or different on each row, and made of words. */
export const titleOf = (columns: readonly Read[]) =>
  best(columns, (c) => {
    if (!["Text", "Any"].includes(c.type) || !c.text || c.filled < 0.6) return 0
    const inWords = c.texts.filter((text) => /\p{L}{2}/u.test(text) && !/^(https?:|[{[<#]|\S+@\S+$)/.test(text)).length / c.texts.length
    if (inWords < 0.6 || (c.repeats && !named(c, NAMES) && !c.own)) return 0
    const long = c.texts.reduce((n, text) => n + text.length, 0) / c.texts.length > 90
    return (
      2 +
      (named(c, NAMES) ? 3 : named(c, ALSO_NAMES) ? 1.5 : 0) +
      (c.own ? 3 : 0) +
      (2 * c.kinds.length) / c.texts.length -
      (named(c, NOT_NAMES) ? 4 : named(c, CODES) ? 3 : 0) -
      (long ? 2 : 0) -
      c.at / 10
    )
  })
