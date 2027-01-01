import type { CSSProperties } from "react"

import type { GristColumnInfo, GristMessages } from "grist-widget-sdk"

/** `label` names the setting and `hint` says what it does. Settings of one `group`, one after another, are drawn under its title. */
type Words<K> = { label: K; hint?: K; group?: K }

export type ChoiceSetting<K, V> = Words<K> & { kind: "choice"; of: readonly V[]; default: V }
export type SwitchSetting<K> = Words<K> & { kind: "switch"; default: boolean }
export type NumberSetting<K, D> = Words<K> & { kind: "number"; whole?: boolean; min?: number; max?: number; default: D }
export type TextSetting<K> = Words<K> & { kind: "text"; default: string }
export type ColourSetting<K> = Words<K> & { kind: "colour"; default: null }
/**
 * A column of the table, by its id; "" for none. `of` says which are offered. Never set, null: the widget takes the
 * column its declaration maps to `mapped`, as a document made before the setting has it, or none. Without `none`,
 * one is always taken: the first offered. The header's menu changes it for a person alone (column-pick.tsx).
 */
export type ColumnSetting<K> = Words<K> & { kind: "column"; of?: (column: GristColumnInfo) => boolean; none: boolean; mapped?: string; default: null }

/**
 * What each reference of the table shows, in this widget: the column its own settings name in Grist, unless another
 * of the table it points to is chosen here. Saved by column id in the option `refShows` (ref-shown.ts), which the
 * page's frame reads: the rows, the form, the search and the menus follow.
 */
export type RefsSetting<K> = Partial<Words<K>> & { kind: "refs"; default: Readonly<Record<string, string>> }

/** The theme's categories, each with its name and its dot, and "none" for no colour. */
export const COLOURS = {
  "category-1": ["blue", "bg-category-1"],
  "category-2": ["amber", "bg-category-2"],
  "category-3": ["green", "bg-category-3"],
  "category-4": ["rose", "bg-category-4"],
  "category-5": ["violet", "bg-category-5"],
  "category-6": ["cyan", "bg-category-6"],
  none: ["noColour", "bg-muted-foreground/50"],
} as const
export type Colour = keyof typeof COLOURS

/** An item of a list: its id, as it is saved, its name, the dot its colour is, and, by option, its switches that nothing changes: on for good, or none. */
export type ListItem = { id: string; name: string; dot?: { className?: string; style?: CSSProperties }; fixed?: Readonly<Record<string, boolean | undefined>> }
type EachSetting<K> = NumberSetting<K, null> | ColourSetting<K> | SwitchSetting<K>
/**
 * A list of items: their order, which are shown, and values for each. `order`
 * and `hidden` name the options that hold a list of ids; a key of `each`, the
 * option that holds a value by id, or the ids it is on for. An id in none is
 * shown, last.
 */
export type ListSetting<K, E> = Omit<Words<K>, "label"> & {
  /** None on a form's fields: the settings call them "Form". */
  label?: K
  kind: "list"
  items: FormItems<K> | (() => readonly ListItem[])
  order: string
  hidden: string
  each: E
}
/** The table's columns, but where the widget maps some to the column `mapped`: there, the mapping decides which and in what order, and the settings say so (`hint`). */
export type FormItems<K = string> = { mapped?: string; hint?: K; without?: readonly string[]; readOnly?: readonly string[] }

/** One of the values `of`, in a list to pick from. */
export const choice = <const K extends string, const V extends string>(s: Words<K> & { of: readonly V[]; default: NoInfer<V> }): ChoiceSetting<K, V> => ({ kind: "choice", ...s })
/** A switch: true or false. */
export const onOff = <const K extends string>(s: Words<K> & { default: boolean }): SwitchSetting<K> => ({ kind: "switch", ...s })
/** A number, typed as in a cell of the document; one with a `max` has a `min`. Without a default, it may be left empty: null. */
export const number = <const K extends string, D extends number | null = null>(
  s: Words<K> & { whole?: boolean; default?: D } & ({ min?: number; max?: undefined } | { min: number; max: number }),
): NumberSetting<K, D> => ({
  kind: "number",
  ...s,
  default: (s.default ?? null) as D,
})
/** A line of text. */
export const text = <const K extends string>(s: Words<K> & { default?: string }): TextSetting<K> => ({ kind: "text", ...s, default: s.default ?? "" })
/** One of the theme's colours, or none; null, its default, is the widget's own choice. */
export const colour = <const K extends string>(s: Words<K>): ColourSetting<K> => ({ kind: "colour", ...s, default: null })
/** A column of the table, or none: what a person's menu ("Group by") starts on, for everyone. */
export const column = <const K extends string>(s: Words<K> & { of?: (column: GristColumnInfo) => boolean; none?: boolean; mapped?: string }): ColumnSetting<K> => ({ kind: "column", ...s, none: s.none ?? true, default: null })
/** What the table's references show, column by column: as in Grist, or another column of the table they point to. */
export const shownRefs = <const K extends string = never>(s: Partial<Words<K>> = {}): RefsSetting<K> => ({ kind: "refs", ...s, default: {} })
/** Items to put in order, to show or hide, each with values of its own. `items` is a hook. */
export const list = <const K extends string, const E extends Readonly<Record<string, EachSetting<string>>>>(
  s: Words<K> & { items: () => readonly ListItem[]; order: string; hidden: string; each: E },
): ListSetting<K, E> => ({ kind: "list", ...s })
/**
 * The fields of a row's form (form-settings.tsx): their order, and which are
 * shown, required or read-only. They are the table's columns, or those mapped
 * to `mapped`. The form is a second way to change a cell: `without` leaves
 * columns out of it, `readOnly` shows them, whatever the settings say.
 */
export const formFields = <const K extends string>(s: Partial<Words<K>> & { mapped?: string; mappedHint?: K; without?: readonly string[]; readOnly?: readonly string[] } = {}): ListSetting<K, Record<never, never>> => {
  const { mapped, mappedHint, without, readOnly, ...words } = s
  return {
    kind: "list",
    ...words,
    items: { mapped, hint: mappedHint, without, readOnly },
    order: "formOrder",
    hidden: "formHidden",
    each: {},
  }
}

export type LineSetting<K> = ChoiceSetting<K, K> | SwitchSetting<K> | NumberSetting<K, number | null> | TextSetting<K> | ColourSetting<K> | ColumnSetting<K>
export type AnySetting<K> = LineSetting<K> | RefsSetting<K> | ListSetting<K, Readonly<Record<string, EachSetting<K>>>>

type ValueOf<S> =
  S extends ChoiceSetting<string, infer V> ? V
  : S extends SwitchSetting<string> ? boolean
  : S extends NumberSetting<string, infer D> ? (D extends number ? number : number | null)
  : S extends TextSetting<string> ? string
  : S extends ColourSetting<string> ? Colour | null
  : S extends ColumnSetting<string> ? string | null
  : S extends RefsSetting<string> ? Readonly<Record<string, string>>
  : S extends ListSetting<string, infer E> ? { order: string[]; hidden: string[] } & { [P in keyof E]: E[P] extends SwitchSetting<string> ? string[] : Record<string, NonNullable<ValueOf<E[P]>>> }
  : never
export type SettingsValues<S> = { [P in keyof S]: ValueOf<S[P]> }

export type Settings<S> = {
  all: S
  messages: Readonly<Record<string, GristMessages>>
  read: (options: Readonly<Record<string, unknown>> | null | undefined) => SettingsValues<S>
}

/** A saved value, when the setting takes it; undefined otherwise. */
export function taken(setting: LineSetting<string>, saved: unknown): string | number | boolean | undefined {
  switch (setting.kind) {
    case "choice":
      return setting.of.find((v) => v === saved)
    case "switch":
      return typeof saved === "boolean" ? saved : undefined
    case "number":
      return typeof saved === "number" && saved >= (setting.min ?? -Infinity) && saved <= (setting.max ?? Infinity) && (!setting.whole || Number.isInteger(saved)) ? saved : undefined
    case "text":
    case "column":
      return typeof saved === "string" ? saved : undefined
    case "colour":
      return typeof saved === "string" && Object.hasOwn(COLOURS, saved) ? saved : undefined
  }
}

/** The ids an option holds, each once. */
export const idsIn = (saved: unknown): string[] => (Array.isArray(saved) ? [...new Set(saved.filter((id) => typeof id === "string"))] : [])
/** The values an option holds, by id. */
export const valuesIn = (saved: unknown): Readonly<Record<string, unknown>> => (saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Record<string, unknown>) : {})

/** Declares a widget's settings, in the order they are drawn: their words are keys of `messages`, or, without any, the text itself. */
export function defineSettings<const S extends Readonly<Record<string, AnySetting<string>>>>(settings: S): Settings<S>
export function defineSettings<K extends string, const S extends Readonly<Record<string, AnySetting<K>>>>(messages: Readonly<Record<string, GristMessages<K>>>, settings: S): Settings<S>
export function defineSettings<S extends Readonly<Record<string, AnySetting<string>>>>(...given: [S] | [Readonly<Record<string, GristMessages>>, S]): Settings<S> {
  // The SDK says a word it has no message for as it is.
  const [messages, settings] = given.length === 1 ? [{}, given[0]] : given
  return {
    all: settings,
    messages,
    read: (options) => {
      const value = (key: string, setting: AnySetting<string>) => {
        if (setting.kind === "refs") return Object.fromEntries(Object.entries(valuesIn(options?.refShows)).filter(([, shows]) => typeof shows === "string"))
        if (setting.kind !== "list") return taken(setting, options?.[key]) ?? setting.default
        const each = Object.entries(setting.each).map(([option, one]) => [
          option,
          one.kind === "switch" ? idsIn(options?.[option]) : Object.fromEntries(Object.entries(valuesIn(options?.[option])).filter(([, saved]) => taken(one, saved) !== undefined)),
        ])
        return { order: idsIn(options?.[setting.order]), hidden: idsIn(options?.[setting.hidden]), ...Object.fromEntries(each) }
      }
      return Object.fromEntries(Object.entries(settings).map(([key, setting]) => [key, value(key, setting)])) as SettingsValues<S>
    },
  }
}
