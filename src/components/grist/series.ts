import { gristCellText, type GristCell } from "grist-widget-sdk"

export type Aggregate = "sum" | "average" | "count"
export const AGGREGATES: readonly Aggregate[] = ["sum", "average", "count"]

export type ChartKind = "bar" | "stacked" | "line" | "area" | "combined" | "pie" | "radar"
export const KINDS: readonly ChartKind[] = ["bar", "stacked", "line", "area", "combined", "pie", "radar"]

/** One point of the chart: a label, and a number per series key (`s0`, `s1`…), null for one that can't be told. */
export type Datum = { label: string } & Record<string, number | string | null>

/** A cell as the category it names: a date and time is its day, on its column's clock. */
const nameOf = (cell: GristCell) => gristCellText(cell, { widgetOptions: { timeFormat: "" } }).trim()

/** Whether a label leaves categories in the order of dates or numbers: one that isn't a value (blank, hidden, an error) doesn't say. */
const hasOrder = (cell: GristCell) => !("value" in cell) || cell.kind === "date" || cell.kind === "datetime" || cell.kind === "number"

/** What tells two categories apart: two rows of another table are two, even under one name. Files have no name here, only their number. */
const keyOf = (cell: GristCell) => ("table" in cell && cell.table !== "_grist_Attachments" ? `${cell.table} ${cell.value}` : nameOf(cell))

/** The names, each once: the second Dupont is "Dupont (2)". */
function apart(names: readonly string[]): string[] {
  const taken = new Set(names)
  const seen = new Set<string>()
  return names.map((name) => {
    let own = name
    for (let n = 2; seen.has(own) || (own !== name && taken.has(own)); n++) own = `${name} (${n})`
    seen.add(own)
    return own
  })
}

/** A group's total. A cell without a number (empty, hidden, an error, a text) isn't a zero: without a number beside it, there is no total. */
function totalOf(cells: readonly GristCell[], fn: Aggregate): number | null {
  const numbers = cells.flatMap((cell) => (cell.kind === "number" ? cell.value : []))
  if (fn === "count") return numbers.length
  if (!numbers.length) return null
  const sum = numbers.reduce((a, b) => a + b, 0)
  return fn === "average" ? sum / numbers.length : sum
}

/** The categories a chart of unordered ones (customers, regions) shows at most: past it, the smallest are one "Other". */
export const MAX_CATEGORIES = 30
/** The slices a pie shows at most: the theme's five chart colours, and grey. */
export const MAX_SLICES = 6
/** The points a chart of ordered categories (dates, numbers, a line) shows at most: past it, neighbours are put together. */
export const MAX_POINTS = 120

type Row = { label: GristCell; values: readonly GristCell[] }
/** A category: its name, its rows, and what stays its own when its name changes ("Dupont (2)", left alone, is "Dupont"), if anything does. */
type Group<R> = readonly [label: string, rows: readonly R[], key?: string]

/** What the rows hold in the column of series `i`. */
const cellsOf = (rows: readonly Row[], i: number) => rows.flatMap(({ values }) => values[i] ?? [])

/**
 * Rows grouped by label, in order of first appearance. Every row is in one
 * group, however many categories there are:
 * - ordered categories (a line's, or every label a date or a number), past
 *   `MAX_POINTS`, are put together with their neighbours, in order, under
 *   "first – last";
 * - the others, and a pie's always, past `MAX_CATEGORIES` (`MAX_SLICES`),
 *   keep the largest (by the first series' value, sign aside) and put the
 *   rest in one "Other" category, a category already named so included;
 * - a pie's negative totals, which are no part of a whole, are one last
 *   category.
 * `name` gives the widget's words.
 */
export function groupRows<R extends Row>(rows: readonly R[], fn: Aggregate, name: (key: "blank" | "other" | "negative") => string, kind: ChartKind = "bar"): Group<R>[] {
  const pie = kind === "pie"
  const max = pie ? MAX_SLICES : MAX_CATEGORIES
  const other = name("other")
  const byKey = new Map<string, R[]>()
  let datesOrNumbers = true
  for (const r of rows) {
    const key = keyOf(r.label)
    if (!hasOrder(r.label)) datesOrNumbers = false
    const group = byKey.get(key)
    if (group) group.push(r)
    else byKey.set(key, [r])
  }
  const merged = (list: Group<R>[]) => list.flatMap(([, group]) => group)
  const first = ([, group]: Group<R>) => totalOf(cellsOf(group, 0), fn) ?? 0
  const names = apart([...byKey.values()].map(([row]) => nameOf(row!.label) || name("blank")))
  let groups: Group<R>[] = [...byKey].map(([key, group], i) => [names[i]!, group, key])
  const negative = pie ? groups.filter((group) => first(group) < 0) : []
  if (negative.length) groups = groups.filter((group) => first(group) >= 0)
  const inOrder = !pie && (datesOrNumbers || kind === "line" || kind === "area" || kind === "combined")

  if (inOrder && groups.length > MAX_POINTS) {
    const size = Math.ceil(groups.length / MAX_POINTS)
    const runs: Group<R>[] = []
    for (let i = 0; i < groups.length; i += size) {
      const run = groups.slice(i, i + size)
      runs.push([run.length > 1 ? `${run[0]![0]} – ${run.at(-1)![0]}` : run[0]![0], merged(run)])
    }
    groups = runs
  } else if (!inOrder && groups.length > max) {
    const ranked = groups.filter(([label]) => label !== other).sort((a, b) => Math.abs(first(b)) - Math.abs(first(a)))
    const kept = new Set(ranked.slice(0, max - 1).map(([label]) => label))
    groups = [...groups.filter(([label]) => kept.has(label)), [other, merged(groups.filter(([label]) => !kept.has(label)))]]
  }
  if (negative.length) groups.push([name("negative"), merged(negative)])
  return groups
}

/** Each series' sum, average or count of its numbers in each group: put-together categories are aggregated from their rows, an average stays one of the rows. */
export const totalsOf = (groups: readonly Group<Row>[], seriesCount: number, fn: Aggregate): Datum[] =>
  groups.map(([label, rows]) => ({ label, ...Object.fromEntries(Array.from({ length: seriesCount }, (_, i) => [`s${i}`, totalOf(cellsOf(rows, i), fn)])) }))

/** The chart's data: its rows grouped, and each group's totals. */
export const buildData = (rows: readonly Row[], seriesCount: number, fn: Aggregate, name: (key: "blank" | "other" | "negative") => string, kind?: ChartKind) =>
  totalsOf(groupRows(rows, fn, name, kind), seriesCount, fn)

/** The theme's chart colours, in their order: a series' colour. */
export const chartColour = (i: number) => `var(--chart-${(i % 5) + 1})`
/** A slice's colour: each of the five once, then grey, which "Other" has whenever there is one. */
export const sliceColour = (i: number) => (i < MAX_SLICES - 1 ? chartColour(i) : "var(--muted-foreground)")
