import { useId, useMemo, useState } from "react"

import { gristErrorText, useGrist, useMessages, type GristCell, type GristColumnInfo, type GristMessages, type GristWidget } from "grist-widget-sdk"
import { defineFirstScreen } from "grist-widget-sdk/app"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

import { firstScreenMessages } from "@/components/grist/first-screen-messages"
import { ReadColumns, useTableColumns } from "@/components/grist/form-settings"
import type { Table } from "@/components/grist/guess"
import { WidgetNote, WidgetShell } from "@/components/grist/shell"

type Picks = Record<string, string | string[]>

/** The types a column may be of, by what its cells hold, when Grist doesn't say them. */
const HOLDS: Partial<Record<GristCell["kind"], readonly string[]>> = { number: ["Numeric", "Int"], text: ["Text", "Choice"], bool: ["Bool"], date: ["Date"], datetime: ["DateTime"], ref: ["Ref"] }

/** `labels`: the required columns of the widget's declaration, in the lists' order, each with its label in `messages`. */
export function firstScreen<K extends string>(
  widget: Pick<GristWidget, "options">,
  messages: Readonly<Record<string, GristMessages<K>>>,
  labels: Readonly<Record<string, K>>,
  guess: (table: Table) => Picks | null
) {
  const slots = Object.entries(labels).map(([name, label]) => {
    const column = widget.options.columns?.find((c) => typeof c !== "string" && c.name === name)
    const { type, allowMultiple = false } = typeof column === "object" ? column : {}
    return { name, label, several: allowMultiple, types: type?.split(",") }
  })

  return defineFirstScreen(function FirstScreen({ preview, full, choose, asking, stopAsking, writing }) {
    const w = useGrist()
    const t = useMessages(messages)
    const g = useMessages(firstScreenMessages)
    const id = useId()
    const { columns, reading } = useTableColumns(w.listColumns, full ? w.currentTableId : null)
    const [changed, setChanged] = useState<Picks>({})
    const [refused, setRefused] = useState<string | null>(null)
    const [busy, setBusy] = useState(false)
    const { records, currentTableId } = w

    // Without full access, a column is known by what the rows hold: its id, no title nor type.
    const all = useMemo(
      (): GristColumnInfo[] =>
        columns.size ? [...columns.values()] : Object.keys(records?.[0]?.cells ?? {}).flatMap((colId) => (colId === "id" || colId === "manualSort" ? [] : [{ colId }])),
      [columns, records]
    )
    const found = useMemo(() => guess({ name: currentTableId ?? "", columns: all, rows: records?.slice(0, 500) ?? [] }), [all, currentTableId, records])

    if (w.readOnly) return <Note>{g("readOnly")}</Note>
    if (!records || (full && reading && !columns.size)) return <WidgetShell />
    if (!all.length) return <Note>{g("noRows")}</Note>

    const fits = ({ colId, type }: GristColumnInfo, types: readonly string[] | undefined) => {
      const seen = type ? [type.split(":")[0]!] : records.map((row) => HOLDS[row.cells[colId]!.kind]).find(Boolean)
      return !types || !seen || seen[0] === "Any" || seen.some((one) => types.includes(one))
    }
    const picks: Picks = { ...found, ...changed, ...(writing as Picks | null) }
    const complete = slots.every(({ name }) => picks[name]?.length)
    const pick = (name: string, value: string | string[]) => {
      setRefused(null)
      setChanged((was) => ({ ...was, [name]: value }))
    }
    const use = async () => {
      setBusy(true)
      setRefused(null)
      try {
        if (!(await choose(picks))) setRefused(g("several"))
      } catch (err) {
        setRefused(g("failed", { error: gristErrorText(err) }))
      } finally {
        setBusy(false)
      }
    }
    const lists = slots.flatMap(({ name, several, ...slot }) => {
      const picked = [picks[name] ?? []].flat()
      const set = (i: number) => (value: string) => pick(name, several ? Object.assign([...picked], { [i]: value }).filter(Boolean) : value)
      return (several ? [...picked, ""] : [picked[0] ?? ""]).map((value, i) => ({ ...slot, key: `${id}${name}${i}`, value, set: set(i), more: i > 0, last: i >= picked.length }))
    })

    return (
      <WidgetShell className="gap-2.5">
        {asking || writing ? (
          <div role="status" className="flex flex-col items-start gap-2 rounded-lg border bg-card p-3 text-xs">
            <h1 className="text-sm font-semibold">{g(writing ? "writing" : "accept")}</h1>
            <p>{g("acceptWhy")}</p>
            {asking ? (
              <>
                <p>{g("orThere")}</p>
                <Button size="sm" variant="outline" onClick={stopAsking}>{g("backToLists")}</Button>
              </>
            ) : null}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <h1 className="text-sm font-semibold">{g(found ? "check" : "pick")}</h1>
              <p className="text-xs text-muted-foreground">{g(found ? "checkWhy" : "pickWhy")}</p>
            </div>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
              {lists.map(({ key, label, types, value, set, more, last }) => (
                <div key={key} className="flex min-w-36 flex-1 flex-col gap-1">
                  <label htmlFor={key} className="text-xs font-medium">{more ? g("another") : t(label)}</label>
                  <NativeSelect id={key} value={value} onChange={(e) => set(e.target.value)}>
                    {/* The first can't be emptied; another one can, which takes it away. */}
                    <NativeSelectOption value="" disabled={!more || last}>{more ? "–" : g("none")}</NativeSelectOption>
                    {all.filter((c) => fits(c, types)).map((c) => (
                      <NativeSelectOption key={c.colId} value={c.colId}>{c.label?.trim() || c.colId.replaceAll("_", " ")}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ))}
              <Button disabled={!complete || busy} onClick={() => void use()}>{g("use")}</Button>
            </div>
          </>
        )}
        {refused ? <Alert variant="destructive"><AlertDescription>{refused}</AlertDescription></Alert> : null}
        {full && !writing && widget.options.requiredAccess !== "full" ? <Alert><AlertDescription>{g("stillFull")}</AlertDescription></Alert> : null}
        <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-lg border border-dashed [&_main]:h-full [&_main]:min-h-0">
          {complete ? (
            <>
              <div className="min-w-0 flex-1">
                <ReadColumns value={columns.size && currentTableId ? { tableId: currentTableId, version: null, columns } : null}>{preview(picks)}</ReadColumns>
              </div>
              <span className="absolute right-0 bottom-0 rounded-tl-lg border-t border-l border-dashed bg-background px-2 py-0.5 text-xs text-muted-foreground">{g("preview")}</span>
            </>
          ) : (
            <WidgetNote>{g("waiting")}</WidgetNote>
          )}
        </div>
      </WidgetShell>
    )
  })
}

function Note({ children }: { children: string }) {
  return <WidgetShell><WidgetNote>{children}</WidgetNote></WidgetShell>
}
