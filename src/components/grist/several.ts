import { useEffect, useState } from "react"

import { useGrist, type GristRow } from "grist-widget-sdk"

const NONE: readonly GristRow[] = []

/**
 * Whether the followed view chose several rows. Grist says nothing of it: for
 * the first bar clicked it gives the empty line, for the next ones the first
 * of their rows, as if it were chosen. The section then has fewer rows than it
 * had, and those that left are still in the table, where a row deleted isn't.
 * Undefined until that is known: the table is read for it, which needs full
 * access, and only when `ask`.
 */
function useNarrowed(rows: readonly { id: number }[], ask: boolean): boolean | undefined {
  const { currentTableId, fetchRows } = useGrist()
  const [whole, setWhole] = useState(rows)
  const [narrowed, setNarrowed] = useState<boolean>()
  const fewer = rows.length > 0 && rows.length < whole.length
  if (!fewer && rows !== whole) {
    setWhole(rows)
    setNarrowed(undefined)
  }
  useEffect(() => {
    if (!ask || !fewer || narrowed || !currentTableId) return
    let late = false
    const here = new Set(rows.map(({ id }) => id))
    const left = new Set(whole.map(({ id }) => id).filter((id) => !here.has(id)))
    // When it can't be read, a view that chooses several is the likelier.
    void fetchRows(currentTableId).then((all) => all.some(({ id }) => left.has(id)), () => true).then((there) => {
      if (late) return
      if (there) setNarrowed(true)
      else setWhole(rows)
    })
    return () => void (late = true)
  }, [ask, fewer, narrowed, currentTableId, fetchRows, rows, whole])
  return fewer ? narrowed : false
}

type Shown = { mode: string; record: GristRow | null; records: GristRow[] | null; mappedRecord: unknown; mappedRecords: { id: number }[] | null }

/**
 * `useGrist()` for a widget that shows one row: of several chosen at once, the first, also where Grist gives none.
 * Only for one that says which row it shows. On the empty line, a row that a filter drops after someone changed it
 * looks the same: a widget that writes to a row it doesn't name would write to one that nobody chose.
 */
export function useFirstOfSeveral<W extends Shown>(w: W): W {
  const record = useNarrowed(w.records ?? NONE, w.mode === "new-row") && w.mode === "new-row" ? w.records![0]! : null
  return record ? { ...w, record, mappedRecord: w.mappedRecords?.find(({ id }) => id === record.id) ?? null } : w
}
