import { useState } from "react"

import { defineGristWidget, useMessages } from "grist-widget-sdk"
import { PlusIcon } from "lucide-react"

import { Tools, WidgetFrame, type Heart } from "@/components/grist/frame"
import { frameMessages } from "@/components/grist/frame-messages"
import { RecordSheet } from "@/components/grist/record-sheet"
import { defineSettings, formFields, onOff } from "@/components/grist/settings"
import { settingsView } from "@/components/grist/settings-view"
import { Button } from "@/components/ui/button"

export const widget = defineGristWidget({
  title: "Grist Widget Template",
  description: "The rows of a table, each opened in its form.",
  languages: ["en", "fr"],
  requiredAccess: "full",
})
export const settings = defineSettings({
  compact: onOff({ label: "Compact rows", default: false }),
  form: formFields(),
})
export const Settings = settingsView(settings)

export default function App() {
  return (
    <WidgetFrame
      title={widget.metadata.title}
      settings={settings}
      form={RecordSheet}
      heart={List}
    />
  )
}

/** The heart: here a list, on any table. Write yours in its place; what it is given is written in src/components/grist/frame.tsx. */
function List({
  rows,
  columns,
  text,
  style,
  options,
  current,
  open,
  add,
  readOnly,
}: Heart<typeof settings.all>) {
  const t = useMessages(frameMessages)
  const [shown, setShown] = useState(100)
  const [name = "", ...others] = columns.keys()
  return (
    <>
      <Tools>
        {readOnly ? null : (
          <Button size="sm" onClick={() => add()}>
            <PlusIcon /> {t("add")}
          </Button>
        )}
      </Tools>
      {rows.slice(0, shown).map((row) => (
        <button
          key={row.id}
          aria-current={row === current}
          onClick={() => open(row)}
          className="flex flex-col gap-1 rounded-lg border bg-card p-3 text-left hover:bg-muted aria-[current=true]:border-primary"
        >
          <span className="font-medium">
            {text(row, name) || t("untitled")}
          </span>
          {options.compact ? null : (
            <span className="flex flex-wrap gap-x-2 text-muted-foreground">
              {others.slice(0, 3).map((column) => (
                <span
                  key={column}
                  style={style(row, column)}
                  className="rounded empty:hidden [&[style]]:px-1.5"
                >
                  {text(row, column)}
                </span>
              ))}
            </span>
          )}
        </button>
      ))}
      {rows.length > shown ? (
        <Button variant="outline" onClick={() => setShown(shown + 100)}>
          {t("more")}
        </Button>
      ) : null}
    </>
  )
}
