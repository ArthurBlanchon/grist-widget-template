import { useCallback, useEffect, useRef, useState } from "react"

import { gristErrorText, useGrist, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

/** `rows` is null until the table is read once; `error` says why it can't be, and what was read before stays. */
export type TableRead = { rows: readonly GristRow[] | null; columns: ReadonlyMap<string, GristColumnInfo>; error: string | null }
const UNREAD: TableRead = { rows: null, columns: new Map(), error: null }

/** How often a table is read again while the widget is in sight, in ms: less often for one that takes long. */
const EVERY = 3000

/**
 * Other tables than the section's, each read once for all who follow it.
 * Grist tells a widget nothing of their changes: they are read again on
 * `again()`, after a write, and every so often while the widget is in sight.
 * The section's own table can be one: it has all its rows here.
 */
export function useTables() {
  const { fetchRows, listColumns } = useGrist()
  const [read, setRead] = useState<Readonly<Record<string, TableRead>>>({})
  const [followed, setFollowed] = useState<Readonly<Record<string, number>>>({})
  const last = useRef(new Map<string, { asked: number; given: number; text?: string }>())

  const readOne = useCallback(
    async (tableId: string) => {
      const at = last.current.get(tableId) ?? { asked: 0, given: 0 }
      last.current.set(tableId, at)
      const turn = ++at.asked
      const got = await Promise.all([fetchRows(tableId), listColumns(tableId)]).then(
        ([rows, columns]) => ({ rows, columns: new Map(columns.map((column) => [column.colId, column])), error: null, text: JSON.stringify([rows, columns]) }),
        (err: unknown) => ({ error: gristErrorText(err), text: gristErrorText(err) }),
      )
      // An older answer never replaces a newer one; the same one again changes nothing.
      if (turn < at.given) return
      at.given = turn
      if (got.text === at.text) return
      at.text = got.text
      const { text: _, ...now } = got
      setRead((all) => ({ ...all, [tableId]: { ...(all[tableId] ?? UNREAD), ...now } }))
    },
    [fetchRows, listColumns],
  )

  const ids = Object.keys(followed).filter((id) => followed[id]).join("|")
  const again = useCallback((only?: string) => Promise.all(ids.split("|").filter((id) => id && (!only || id === only)).map(readOne)), [ids, readOne])
  useEffect(() => {
    if (!ids) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let over = false
    const turn = async () => {
      const began = Date.now()
      if (document.visibilityState === "visible") await again()
      if (!over) timer = setTimeout(turn, Math.max(EVERY, 10 * (Date.now() - began)))
    }
    void turn()
    return () => {
      over = true
      clearTimeout(timer)
    }
  }, [ids, again])

  const follow = useCallback((tableId: string) => {
    const count = (by: number) => setFollowed((all) => ({ ...all, [tableId]: (all[tableId] ?? 0) + by }))
    count(1)
    return () => count(-1)
  }, [])
  return { read, follow, again }
}
