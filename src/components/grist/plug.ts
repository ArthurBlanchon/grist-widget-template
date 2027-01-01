import type { FormValue } from "@/components/grist/fields"
import { formValue, type GristFieldState } from "@/components/grist/use-grist-form"

/** What most components of a list take. */
export type Option = { value: string; label: string }

export type Plug = {
  /** As React Hook Form gives them, and shadcn's docs use them: `<Input {...field} />`, `value={field.value} onValueChange={field.onChange}`. */
  // oxlint-disable-next-line typescript/no-explicit-any -- a text, true or false, or a list, as its column says
  field: { id: string; name: string; value: any; onChange: (next?: unknown) => void; disabled: boolean; "aria-invalid": true | undefined; "aria-describedby": string | undefined }
  /** The same value, for a component that takes a number, a day or an option (a list of them for a choice list). `field.onChange` takes any of them back. */
  readonly number: number | undefined
  readonly date: Date | undefined
  // oxlint-disable-next-line typescript/no-explicit-any
  readonly option: any
  /** A choice's, and the rows a reference can point to. */
  options: Option[]
}

const list = (value: FormValue) => (Array.isArray(value) ? value : typeof value === "string" && value ? [value] : [])

/** The props that give any component a cell: its value, its change, its state. */
export function plug(state: GristFieldState): Plug {
  const { field, value, id, disabled, issue, conflict } = state
  const invalid = issue || conflict ? true : undefined
  const names = [...field.choices, ...(/^choice/.test(field.kind) ? list(value).filter((one) => !field.choices.includes(one)) : [])]
  const options = state.options?.map((row) => ({ value: String(row.id), label: row.label })) ?? names.map((name) => ({ value: name, label: name }))

  const write = (next: unknown): FormValue | undefined => {
    // A calendar gives the day that was clicked: the time stays.
    if (next instanceof Date && field.kind === "datetime") return `${formValue(field, next).toString().slice(0, 10)}T${(typeof value === "string" && value.split("T")[1]) || "00:00"}`
    if (next === null || typeof next !== "object" || next instanceof Date) return formValue(field, next)
    if (Array.isArray(next)) return next.map((one: string | Option) => (typeof one === "string" ? one : one.value))
    const { type, target, value: own } = next as { type?: string; target?: HTMLInputElement; value?: unknown }
    if (typeof own === "string") return own
    // A click or a key isn't a value: a component that gives its event first keeps the cell as it is.
    if (type !== "change" && type !== "input") return undefined
    return target!.type === "checkbox" ? target!.checked : target!.value
  }

  return {
    field: {
      id,
      name: field.colId,
      value,
      onChange: (next) => {
        const then = write(next)
        if (then !== undefined) state.onChange(then)
      },
      disabled,
      "aria-invalid": invalid,
      "aria-describedby": invalid && `${id}-note`,
    },
    number: state.number,
    get date() {
      const [, y, m, d] = /^(\d{4})-(\d\d)-(\d\d)/.exec(typeof value === "string" ? value : "") ?? []
      return y ? new Date(Number(y), Number(m) - 1, Number(d)) : undefined
    },
    get option() {
      const chosen = list(value).map((one) => options.find((option) => option.value === one) ?? { value: one, label: one })
      return field.kind === "choiceList" || field.kind === "refList" ? chosen : (chosen[0] ?? null)
    },
    options,
  }
}
