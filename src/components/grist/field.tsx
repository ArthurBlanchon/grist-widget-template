import { useRef, type ReactNode, type SyntheticEvent } from "react"

import { CheckIcon, XIcon } from "lucide-react"

import { UNFINISHED, type Field, type FieldKind, type FormValue } from "@/components/grist/fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

/** A row a reference can point to, labelled by the column it shows. */
export type RefOption = { id: number; label: string }

export type FieldControlProps = {
  field: Field
  value: FormValue
  onChange: (value: FormValue) => void
  /** The control's id, for its label. */
  id: string
  /** Ref: the rows it can point to. */
  options?: readonly RefOption[]
  /** "None" in a list, the hint on a field that can't be edited, and a list of references' "Add…" and "Remove {name}". */
  labels: { none: string; readOnly: string; add?: string; remove?: (name: string) => string }
  /** Shown but not edited: a document open read-only. */
  disabled?: boolean
  /** The value can't be written as it is; `describedBy` is the id of the text that says why. */
  invalid?: boolean
  describedBy?: string
  /** The id of the text naming the field, for a control made of several (a list of choices). */
  labelledBy?: string
}

const text = (value: FormValue) => (typeof value === "string" ? value : "")

/** A text of several lines: a browser's one-line box drops its line breaks. */
export const LINES = /[\r\n]/

/** What every single control takes: its id, its state, and how it says it is wrong. */
const common = ({ id, disabled, invalid, describedBy }: FieldControlProps) => ({
  id,
  disabled,
  "aria-invalid": invalid ? true : undefined,
  "aria-describedby": invalid ? describedBy : undefined,
})

/** Text, and any type with no control of its own. */
export function TextField(props: FieldControlProps) {
  return <Input {...common(props)} value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** Text whose column wraps, or that has several lines. */
export function LongTextField(props: FieldControlProps) {
  return <Textarea {...common(props)} value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** Numeric and Int: text, read when it is written (`toCell`) as Grist reads what is typed in its cell. */
export function NumberField(props: FieldControlProps) {
  return (
    <Input
      {...common(props)}
      inputMode={props.field.kind === "int" ? "numeric" : "decimal"}
      value={text(props.value)}
      onChange={(e) => props.onChange(e.target.value)}
    />
  )
}

/** Bool (Toggle). */
export function BoolField({ id, disabled, value, onChange, invalid, describedBy }: FieldControlProps) {
  return <Switch id={id} disabled={disabled} aria-describedby={invalid ? describedBy : undefined} checked={value === true} onCheckedChange={(checked) => onChange(checked === true)} />
}

/**
 * The browser's own date box. Half filled, or on a day that doesn't exist, it
 * gives the page an empty text, as an empty box does, and one that was empty
 * sends no event: it is read again when it is left, and at Enter, which saves.
 */
function DateBox({ type, ...props }: FieldControlProps & { type: "date" | "datetime-local" }) {
  // This box's own: a value half typed on a row left since is in no box.
  const unfinished = useRef(false)
  const read = ({ currentTarget: { validity, value } }: SyntheticEvent<HTMLInputElement>) => {
    unfinished.current = validity.badInput
    props.onChange(validity.badInput ? UNFINISHED : value)
  }
  const readAgain = (e: SyntheticEvent<HTMLInputElement>) => {
    if (e.currentTarget.validity.badInput !== unfinished.current) read(e)
  }
  const day = text(props.value)
  return (
    <Input
      {...common(props)}
      type={type}
      // Given a text that is no date, a browser erases what is being typed.
      value={/^\d+-\d\d-\d\d/.test(day) ? day : ""}
      onChange={read}
      onBlur={readAgain}
      onKeyDown={(e) => e.key === "Enter" && readAgain(e)}
      // Erased to the end, or finished: nothing is said while a first date is being typed.
      onKeyUp={(e) => unfinished.current && readAgain(e)}
    />
  )
}

/** Date: a day. */
export function DateField(props: FieldControlProps) {
  return <DateBox {...props} type="date" />
}

/** DateTime: a day and a time, on the column's clock (`toValue` and `toCell` convert). */
export function DateTimeField(props: FieldControlProps) {
  return <DateBox {...props} type="datetime-local" />
}

/** Choice: the column's choices, and the cell's own value when it is none of them. */
export function ChoiceField(props: FieldControlProps) {
  const { field, labels } = props
  const value = text(props.value)
  const choices = value && !field.choices.includes(value) ? [...field.choices, value] : field.choices
  return (
    <NativeSelect {...common(props)} value={value} onChange={(e) => props.onChange(e.target.value)}>
      <NativeSelectOption value="">{labels.none}</NativeSelectOption>
      {choices.map((choice) => (
        <NativeSelectOption key={choice} value={choice}>
          {choice}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

/** ChoiceList: a button to press per choice, the cell's own values included. One that is chosen is filled and ticked, the others only outlined. */
export function ChoiceListField({ field, value, onChange, disabled, labelledBy, invalid, describedBy }: FieldControlProps) {
  const chosen = Array.isArray(value) ? value : []
  const choices = [...field.choices, ...chosen.filter((choice) => !field.choices.includes(choice))]
  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={invalid ? describedBy : undefined} className="flex flex-wrap gap-1">
      {choices.map((choice) => {
        const on = chosen.includes(choice)
        return (
          <Button
            key={choice}
            type="button"
            size="sm"
            variant={on ? "default" : "outline"}
            className={on ? undefined : "text-muted-foreground"}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? chosen.filter((other) => other !== choice) : [...chosen, choice])}
          >
            {on ? <CheckIcon data-icon="inline-start" aria-hidden /> : null}
            {choice}
          </Button>
        )
      })}
    </div>
  )
}

/** Ref: the rows of the table it points to; before they are read, the row the cell holds. */
export function RefField(props: FieldControlProps) {
  const value = text(props.value)
  const rows = props.options ?? (value ? [{ id: Number(value), label: `#${value}` }] : [])
  return (
    <NativeSelect {...common(props)} value={value} onChange={(e) => props.onChange(e.target.value)}>
      <NativeSelectOption value="">{props.labels.none}</NativeSelectOption>
      {rows.map((row) => (
        <NativeSelectOption key={row.id} value={String(row.id)}>
          {row.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

/**
 * RefList: the rows the cell points to, each with a button that takes it out, then a list of the other rows of
 * the table to add one from. The list has the field's id: its label names it.
 */
export function RefListField(props: FieldControlProps) {
  const { value, onChange, disabled, labels } = props
  const chosen = Array.isArray(value) ? value : []
  const rows = props.options ?? []
  const nameOf = (id: string) => rows.find((row) => String(row.id) === id)?.label ?? `#${id}`
  const others = rows.filter((row) => !chosen.includes(String(row.id)))
  return (
    <div className="flex flex-col gap-1">
      {chosen.length ? (
        <ul className="flex flex-wrap gap-1">
          {chosen.map((id) => (
            <li key={id} className="flex max-w-full items-center gap-0.5 rounded-md bg-secondary py-0.5 pr-0.5 pl-2 text-[0.8rem] text-secondary-foreground">
              <span className="truncate">{nameOf(id)}</span>
              {disabled ? null : (
                <Button type="button" size="icon-xs" variant="ghost" aria-label={labels.remove?.(nameOf(id))} onClick={() => onChange(chosen.filter((other) => other !== id))}>
                  <XIcon aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {/* It holds nothing itself: choosing a row adds it, and the list is ready for another. */}
      <NativeSelect {...common(props)} value="" disabled={disabled || props.options === undefined} onChange={(e) => e.target.value && onChange([...chosen, e.target.value])}>
        <NativeSelectOption value="">{labels.add ?? labels.none}</NativeSelectOption>
        {others.map((row) => (
          <NativeSelectOption key={row.id} value={String(row.id)}>
            {row.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

/** A cell that can't be edited (a formula, attachments where files aren't handled): its text, as its column shows it. */
export function ReadOnlyField({ id, value, labels }: FieldControlProps) {
  const Box = LINES.test(text(value)) ? Textarea : Input
  return <Box id={id} readOnly value={text(value)} title={labels.readOnly} className="bg-muted" />
}

/**
 * A control per kind: a kind added to `FieldKind` doesn't compile without
 * one. A row's files are a form's (`FilesField`): they
 * bring the file viewer, which a widget that sets one value doesn't carry.
 */
const CONTROLS: Record<Exclude<FieldKind, "files">, (props: FieldControlProps) => ReactNode> = {
  text: TextField,
  longText: LongTextField,
  number: NumberField,
  int: NumberField,
  bool: BoolField,
  date: DateField,
  datetime: DateTimeField,
  choice: ChoiceField,
  choiceList: ChoiceListField,
  ref: RefField,
  refList: RefListField,
  readonly: ReadOnlyField,
}

/** The control of a field, by its column's type. */
export function FieldControl(props: FieldControlProps) {
  const { kind } = props.field
  const Control = CONTROLS[kind === "files" ? "readonly" : kind]
  return <Control {...props} />
}
