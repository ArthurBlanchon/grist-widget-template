import { useEffect, useRef, useState } from "react"

import type { GristRow } from "grist-widget-sdk"

/** How long after its next choice Grist may still send the rows, in ms: 100 for 6,000 of them. */
const LATE = 300

/**
 * The row a person selected, by its number, and `select` for the one they
 * select here. When it goes, Grist goes to another by itself, and says so
 * just before the rows do: nobody chose that one, so none is selected until
 * somebody does. A section that follows another gets other rows altogether:
 * there, as on opening, Grist's own choice stands.
 */
export function useCurrent(at: number | undefined, records: readonly GristRow[] | null): [number | null, (id: number) => void] {
  const [chosen, select] = useState<number | null>(null)
  if (chosen === null && at !== undefined) select(at)

  const rows = useRef<{ ids: ReadonlySet<number>; left: number }>({ ids: new Set(), left: 0 })
  useEffect(() => {
    const { ids: were } = rows.current
    const ids = new Set(records?.map(({ id }) => id))
    rows.current.ids = ids
    if (chosen === null || !were.has(chosen) || ids.has(chosen)) return
    rows.current.left = Date.now()
    if (![...ids].some((id) => were.has(id))) select(null)
  }, [records, chosen])

  useEffect(() => {
    if (at === undefined) return
    const gone = () => chosen !== null && !rows.current.ids.has(chosen)
    if (gone() && Date.now() - rows.current.left > LATE) return select(at)
    const timer = setTimeout(() => !gone() && select(at), LATE)
    return () => clearTimeout(timer)
    // Only when Grist says another.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [at])
  return [chosen, select]
}
