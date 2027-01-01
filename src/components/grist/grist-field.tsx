import { gristCellText, useMessages, type GristCell, type GristColumnInfo } from "grist-widget-sdk"
import type { ReactNode } from "react"

import { LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import { FieldControl, ReadOnlyField } from "@/components/grist/field"
import { useFileNames } from "@/components/grist/files"
import { FilesField } from "@/components/grist/files-field"
import { formMessages } from "@/components/grist/form-messages"
import { plug, type Plug } from "@/components/grist/plug"
import type { GristFieldState, GristForm } from "@/components/grist/use-grist-form"

/**
 * A column of the form: its name, the control its type takes, and under it
 * why its value can't be written, or, when someone else changed it
 * meanwhile, both values and the choice between them. A cell the access
 * rules hide is a line that says so.
 */
export function GristField({ form, column, children }: { form: GristForm; column: GristColumnInfo; children?: (plug: Plug) => ReactNode }) {
  const t = useMessages(formMessages)
  const state = form.field(column.colId)
  if (!state) return null
  const { field, id, is, issue, conflict, files } = state
  const labelId = `${id}-label`
  const noteId = `${id}-note`
  const name = (
    <>
      {field.label}
      {state.required ? <span className="font-normal text-muted-foreground"> {t("required")}</span> : null}
    </>
  )
  const control = {
    field,
    value: state.value,
    onChange: state.onChange,
    id,
    options: state.options,
    labels: { none: t("none"), readOnly: t("readOnlyField"), add: t("addRef"), remove: (name: string) => t("removeRef", { name }) },
    disabled: state.disabled || is === "readOnly",
    invalid: Boolean(issue ?? conflict),
    describedBy: noteId,
    labelledBy: labelId,
  }
  return (
    <div id={`${id}-field`} className="flex flex-col gap-1">
      {is === "hidden" || field.kind === "choiceList" || field.kind === "files" ? (
        <span id={labelId} className="text-sm font-medium">
          {name}
        </span>
      ) : (
        <label id={labelId} htmlFor={id} className="text-sm font-medium">
          {name}
        </label>
      )}
      {is === "hidden" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LockIcon className="size-4 shrink-0" aria-hidden />
          {t("hiddenField")}
        </p>
      ) : field.kind === "files" ? (
        <FilesField key={files.key} {...control} onBusy={files.onBusy} onAdd={files.onAdd} arriving={files.arriving} />
      ) : is === "readOnly" ? (
        <ReadOnlyField {...control} value={state.text} />
      ) : children ? (
        // Off for a viewer, whatever the component calls it.
        <fieldset disabled={state.disabled} aria-labelledby={labelId} className="contents">
          {children(plug(state))}
        </fieldset>
      ) : (
        // What a date box holds half typed is known to the browser only: another row, and Cancel, start with another box.
        <FieldControl key={field.kind === "date" || field.kind === "datetime" ? files.key : undefined} {...control} />
      )}
      {issue ? (
        <p id={noteId} className="text-xs text-destructive">
          {typeof issue === "string" ? t(issue) : "unfit" in issue ? t("unfit", { value: issue.unfit }) : t("notSaved", { error: issue.refused })}
        </p>
      ) : conflict ? (
        <div ref={inSight} role="alert" className="flex flex-col gap-2 rounded-lg border border-warning/60 bg-warning/15 px-3 py-2 text-sm">
          <div id={noteId} className="max-h-40 overflow-y-auto wrap-anywhere whitespace-pre-wrap">
            <p>{t("changedMeanwhile")}</p>
            <Value name="theirs" cell={conflict.theirs} state={state} />
            <Value name="mine" cell={conflict.mine} state={state} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={conflict.takeTheirs}>
              {t("takeTheirs")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={conflict.keepMine}>
              {t("keepMine")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Under a long text, the choice would be out of the panel. Not from a field the person isn't in. */
const inSight = (choice: HTMLElement | null) => {
  if (choice?.parentElement?.contains(document.activeElement)) choice.scrollIntoView?.({ block: "nearest" })
}

/** One of the two values to choose from, in words: a reference by its row's name, files by theirs. */
function Value({ name, cell, state: { field, options } }: { name: "mine" | "theirs"; cell: GristCell; state: GristFieldState }) {
  const t = useMessages(formMessages)
  const rows = field.kind === "refList"
  const fileName = useFileNames(cell.kind === "refs" && !rows ? cell.value : [])
  const text =
    cell.kind === "bool"
      ? t(cell.value ? "yes" : "no")
      : cell.kind === "refs"
        ? cell.value.map((id) => (rows ? (options?.find((row) => row.id === id)?.label ?? `#${id}`) : fileName(id))).join(", ")
        : ((cell.kind === "ref" && options?.find((row) => row.id === cell.value)?.label) || gristCellText(cell, field))
  return <p>{t(name, { value: text || t("none") })}</p>
}

/** Saves the form: off while there is nothing to save, or something to put right first. When Grist refuses, it says why. */
export function GristSave({ form, onSaved }: { form: GristForm; onSaved?: (rowId: number) => void }) {
  const t = useMessages(formMessages)
  return (
    <>
      {form.refused ? (
        <p role="alert" className="order-first mr-auto text-xs text-destructive">
          {form.byRule ? form.refused : t("notSaved", { error: form.refused })}
        </p>
      ) : null}
      <Button
        // Enter in a field presses the form's submit button: here it saves, and the page stays.
        type="submit"
        disabled={!form.canSave}
        onClick={(e) => {
          e.preventDefault()
          void form.save().then((rowId) => rowId !== null && onSaved?.(rowId))
        }}
      >
        {form.saving ? t("saving") : t("save")}
      </Button>
    </>
  )
}
