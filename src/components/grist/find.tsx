import { useCallback, useMemo, useRef, useState } from "react";

import {
  gristCellText,
  gristInputText,
  useMessages,
  type GristCell,
  type GristColumnInfo,
} from "grist-widget-sdk";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";

import { stylesOf } from "@/components/grist/cell";
import { today } from "@/components/grist/days";
import { findMessages } from "@/components/grist/find-messages";
import { sourceOf, type Row } from "@/components/grist/rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** The days a person keeps of a date: a ready period, or from a day to a day, either end open. */
export type FindDates = { period?: Period; from?: string; to?: string };
const PERIODS = ["past", "today", "week", "month", "future"] as const;
type Period = (typeof PERIODS)[number];

/** What a person keeps of one field: some of its values, `""` standing for none; of a date, its days. */
export type FindFilter = { colId: string; values: string[]; dates?: FindDates };

/** What a person looks for: a text, and the values of some fields. */
export type Find = { search: string; filters: FindFilter[] };

export const NO_FIND: Find = { search: "", filters: [] };

/** A field a filter can be on, when it is a Choice, a Choice List, a Reference, a Reference List or a date. `colId` is the name the widget's code reads it by. */
export type FindField = {
  colId: string;
  label: string;
  column?: GristColumnInfo;
};

/** Values a filter shows as buttons; past them, a list to search. */
const FILTER_BUTTONS = 8;
/** Values a list to search shows at once: more is a search to narrow. */
const VALUES_LISTED = 50;

/** Text as a search compares it: lower case, without accents. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const texts = (saved: unknown): string[] | null =>
  Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : null;

/** A find as it was kept, whatever was kept: before there were several filters, `filter` held the one. */
export function parseFind(saved: unknown): Find {
  if (!saved || typeof saved !== "object") return NO_FIND;
  const { search, filters, filter } = saved as {
    search?: unknown;
    filters?: unknown;
    filter?: unknown;
  };
  const kept = (
    Array.isArray(filters) ? filters : filter ? [filter] : []
  ).flatMap((one: unknown): FindFilter[] => {
    const { colId, values, dates } = (
      one && typeof one === "object" ? one : {}
    ) as Partial<FindFilter>;
    const list = texts(values);
    const day = (v: unknown) =>
      typeof v === "string" && DAY.test(v) ? v : undefined;
    const kept =
      dates && typeof dates === "object"
        ? {
            period: PERIODS.find((p) => p === dates.period),
            from: day(dates.from),
            to: day(dates.to),
          }
        : undefined;
    return typeof colId === "string" && list
      ? [{ colId, values: list, ...(kept ? { dates: kept } : {}) }]
      : [];
  });
  return {
    search: typeof search === "string" ? search : "",
    filters: kept.filter(
      (f, i) => kept.findIndex((g) => g.colId === f.colId) === i,
    ),
  };
}

const DAY = /^\d{4}-\d\d-\d\d$/;

/** A cell's values as a filter offers them: each choice of a list, each row a reference names, as Grist writes it; a date's day, `"2026-01-31"`; none for an empty or hidden cell. */
export function cellValues(cell: GristCell | undefined): string[] {
  if (
    !cell ||
    cell.kind === "empty" ||
    cell.kind === "hidden" ||
    cell.kind === "pending"
  )
    return [];
  if (cell.kind === "date") return [cell.value];
  // The day it is where the column says, as Grist shows it.
  if (cell.kind === "datetime")
    return [
      gristInputText({ type: `DateTime:${cell.timezone}` }, cell.value).slice(
        0,
        10,
      ),
    ];
  const all =
    cell.kind === "list"
      ? cell.value.map((item) => gristCellText(item))
      : cell.kind === "refs" && cell.shown
        ? cell.shown.map((item) => gristCellText(item))
        : [gristCellText(cell)];
  return all.filter((value) => value !== "");
}

const FILTERABLE = /^(Choice|ChoiceList|Ref|RefList|Date|DateTime)\b/;
const isDate = (field: FindField) => /^Date/.test(field.column?.type ?? "");

/** A filter as it shows: its field, every value to offer and those kept; a date's has `dates` and no values. */
type FoundFilter = {
  field: FindField;
  values: string[];
  chosen: string[];
  dates?: FindDates;
};

const shift = (day: string, days: number) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

/** The first and last day a person keeps, `""` for an open end; null when they keep every day. `on` is today. */
export function daysKept(
  { period, from = "", to = "" }: FindDates,
  on: string,
): [string, string] | null {
  if (period === "today") return [on, on];
  if (period === "past") return ["", shift(on, -1)];
  if (period === "future") return [shift(on, 1), ""];
  if (period === "week") {
    // From Monday to Sunday.
    const monday = shift(on, -((new Date(on).getUTCDay() + 6) % 7));
    return [monday, shift(monday, 6)];
  }
  if (period === "month") return [`${on.slice(0, 8)}01`, `${on.slice(0, 8)}31`];
  return from || to ? [from, to] : null;
}

/**
 * What a person's find lets through, among `items`: those its search finds in `textOf`, among those that have, for
 * each of its filters, any of the values kept, or a day among those kept. `valuesOf` gives an item's values in a
 * field, as text: `cellValues` of its cell.
 */
export function findIn<T>(
  find: Find,
  items: readonly T[],
  {
    fields,
    valuesOf,
    textOf,
    on = today(),
  }: {
    fields: readonly FindField[];
    valuesOf: (item: T, colId: string) => readonly string[];
    textOf: (item: T) => string;
    on?: string;
  },
) {
  const filterable = fields.filter(
    (f, i, all) =>
      FILTERABLE.test(f.column?.type ?? "") &&
      all.findIndex((g) => g.colId === f.colId) === i,
  );
  /** The filters on a field that is still there, each with every value to offer: the column's choices, then what the items hold, then "none" when an item has none. A date's has no values, but days. */
  const filters = find.filters.flatMap(
    ({ colId, values: chosen, dates = {} }): FoundFilter[] => {
      const field = filterable.find((f) => f.colId === colId);
      if (!field) return [];
      if (isDate(field)) return [{ field, values: [], chosen: [], dates }];
      const of = items.map((item) => valuesOf(item, colId));
      const held = new Set(of.flat());
      const choices = field.column?.type?.startsWith("Choice")
        ? [...stylesOf(field.column).keys()]
        : [];
      const values = [
        ...new Set([
          ...choices,
          ...[...held].sort((a, b) =>
            a.localeCompare(b, undefined, { numeric: true }),
          ),
        ]),
        ...(of.some((v) => !v.length) ? [""] : []),
      ];
      return [{ field, values, chosen }];
    },
  );
  type Keeps = { colId: string; keeps: (values: readonly string[]) => boolean };
  const kept = filters.flatMap(
    ({ field: { colId }, chosen, dates }): Keeps[] => {
      const days = dates && daysKept(dates, on);
      if (days)
        return [
          {
            colId,
            keeps: (values) =>
              values.some(
                (day) => day >= days[0] && (!days[1] || day <= days[1]),
              ),
          },
        ];
      const set = new Set(chosen);
      return set.size
        ? [
            {
              colId,
              keeps: (values) =>
                values.length ? values.some((v) => set.has(v)) : set.has(""),
            },
          ]
        : [];
    },
  );
  const search = fold(find.search.trim());
  const filtering = search !== "" || kept.length > 0;
  const matches = (item: T) =>
    kept.every(({ colId, keeps }) => keeps(valuesOf(item, colId))) &&
    (!search || fold(textOf(item)).includes(search));
  return { filterable, filters, filtering, matches };
}

export type Found = Omit<ReturnType<typeof findIn>, "matches">;

/**
 * Something of a person's own, kept in their browser under `key` and written back on each change; nothing is kept
 * without a key, or where the browser gives the widget no storage. `parse` and `blank` are the same at each render.
 */
export function useRemembered<V>(
  key: string | null,
  parse: (saved: unknown) => V,
  blank: (value: V) => boolean,
): [V, (value: V) => void] {
  const read = (): V => {
    try {
      return parse(
        key ? JSON.parse(localStorage.getItem(key) ?? "null") : null,
      );
    } catch {
      // No storage (saved in the document, a private window, blocked site data): nothing remembered.
      return parse(null);
    }
  };
  const [state, setState] = useState(() => ({ key, value: read() }));
  // Another key: its own, read once.
  if (state.key !== key) setState({ key, value: read() });
  const set = useCallback(
    (value: V) => {
      setState({ key, value });
      if (!key) return;
      try {
        if (blank(value)) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Not remembered: it still applies until the widget closes.
      }
    },
    [key, blank],
  );
  return [state.key === key ? state.value : read(), set];
}

/** Nothing is looked for: nothing to keep. */
export const noFind = (find: Find) => !find.search && !find.filters.length;

/**
 * A heart's rows under a person's search and filter, remembered per widget and table: the search looks in every
 * column as Grist writes it, and a filter is offered on each Choice, Choice List, Reference and Reference List. `rows` is what they let through.
 */
export function useRowFind({
  rows,
  columns,
  text,
  from = (row) => row,
}: {
  rows: readonly Row[];
  columns: ReadonlyMap<string, GristColumnInfo>;
  text: (of: Row, column: string) => string;
  /** The row that holds a column's cell, where `rows` don't have every column: the same one read from its table. */
  from?: (row: Row, column: string) => Row;
}) {
  const tableId = rows.length ? sourceOf(rows[0]!)?.tableId : null;
  const [find, onChange] = useRemembered(
    tableId ? `grist-widgets${location.pathname}find/${tableId}` : null,
    parseFind,
    noFind,
  );
  const names = [...columns.keys()];
  const { matches, ...found } = findIn(find, rows, {
    fields: names.map((name) => ({
      colId: name,
      label: columns.get(name)!.label?.trim() || name,
      column: columns.get(name),
    })),
    valuesOf: (row, name) => cellValues(from(row, name).cells[name]),
    textOf: (row) => names.map((name) => text(row, name)).join("\n"),
  });
  return {
    find,
    onChange,
    found,
    rows: found.filtering ? rows.filter(matches) : rows,
  };
}

type Props<V extends Find> = {
  found: Found;
  find: V;
  onChange: (find: V) => void;
  /** The widget's own words, in place of "Search" and "Show all". */
  labels?: { search?: string; showAll?: string };
};

/** In the header: the search, and the list of the fields a filter can be added on. */
export function SearchAndFilter<V extends Find>({
  found: { filterable, filters },
  find,
  onChange,
  labels,
}: Props<V>) {
  const t = useMessages(findMessages);
  const free = filterable.filter(
    (f) => !filters.some(({ field }) => field.colId === f.colId),
  );
  return (
    <>
      <Input
        type="search"
        aria-label={labels?.search ?? t("search")}
        placeholder={t("searchPlaceholder")}
        value={find.search}
        onChange={(e) => onChange({ ...find, search: e.target.value })}
        className="h-8 w-44"
      />
      {free.length > 0 ? (
        <div className="w-40">
          {/* It always shows "Filter by": choosing a field adds its filter under the header. */}
          <NativeSelect
            aria-label={t("filterBy")}
            value=""
            onChange={(e) =>
              e.target.value &&
              onChange({
                ...find,
                filters: [
                  ...find.filters,
                  { colId: e.target.value, values: [] },
                ],
              })
            }
          >
            <NativeSelectOption value="">
              {filters.length ? t("addFilter") : t("filterBy")}
            </NativeSelectOption>
            {free.map((f) => (
              <NativeSelectOption key={f.colId} value={f.colId}>
                {f.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}
    </>
  );
}

/** Under the header, once there is something to filter: each filter with its values and a button to remove it, then "Show all". */
export function FilterBar<V extends Find>({
  found: { filters, filtering },
  find,
  onChange,
  labels,
  className,
}: Props<V> & { className?: string }) {
  const t = useMessages(findMessages);
  if (!filters.length && !filtering) return null;
  const keep = (colId: string, values: string[], dates?: FindDates) =>
    onChange({
      ...find,
      filters: find.filters.map((f) =>
        f.colId === colId ? { colId, values, ...(dates ? { dates } : {}) } : f,
      ),
    });
  const name = (v: string) => v || t("none");
  return (
    <div
      className={className ?? "flex flex-wrap items-center gap-x-3 gap-y-1.5"}
    >
      {filters.map(({ field, values, chosen, dates }) => (
        <div
          key={field.colId}
          role="group"
          aria-label={field.label}
          className="flex flex-wrap items-center gap-1"
        >
          {/* The name and its cross stay together, ahead of the values: the cross never goes alone on a line. */}
          <span className="flex items-center text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
            {field.label}
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t("removeFilter", { name: field.label })}
              onClick={() =>
                onChange({
                  ...find,
                  filters: find.filters.filter((f) => f.colId !== field.colId),
                })
              }
            >
              <XIcon />
            </Button>
          </span>
          {dates ? (
            <>
              {PERIODS.map((period) => (
                <Button
                  key={period}
                  size="xs"
                  variant={dates.period === period ? "secondary" : "outline"}
                  aria-pressed={dates.period === period}
                  onClick={() =>
                    keep(
                      field.colId,
                      [],
                      dates.period === period ? {} : { period },
                    )
                  }
                >
                  {t(period)}
                </Button>
              ))}
              {/* A day typed takes the place of the period pressed. */}
              {(["from", "to"] as const).map((end) => (
                <label
                  key={end}
                  className="flex items-center gap-1 text-xs text-muted-foreground"
                >
                  {t(end)}
                  <Input
                    type="date"
                    value={dates[end] ?? ""}
                    onChange={(e) =>
                      keep(field.colId, [], {
                        from: dates.from,
                        to: dates.to,
                        [end]: e.target.value || undefined,
                      })
                    }
                    className="h-6 w-32 px-1 text-xs"
                  />
                </label>
              ))}
            </>
          ) : values.length > FILTER_BUTTONS ? (
            <ValuePicker
              label={field.label}
              values={values}
              chosen={chosen}
              name={name}
              onChange={(next) => keep(field.colId, next)}
            />
          ) : (
            values.map((v) => {
              const on = chosen.includes(v);
              return (
                <Button
                  key={v}
                  size="xs"
                  variant={on ? "secondary" : "outline"}
                  aria-pressed={on}
                  onClick={() =>
                    keep(
                      field.colId,
                      on ? chosen.filter((x) => x !== v) : [...chosen, v],
                    )
                  }
                >
                  {name(v)}
                </Button>
              );
            })
          )}
        </div>
      ))}
      {filtering ? (
        <Button
          size="xs"
          variant="ghost"
          className="ml-auto"
          onClick={() => onChange({ ...find, ...NO_FIND })}
        >
          <XIcon />
          {labels?.showAll ?? t("showAll")}
        </Button>
      ) : null}
    </div>
  );
}

/** A filter's values past what fits as buttons: a list to search, where several are kept. It lists the first fifty that match. */
function ValuePicker({
  label,
  values,
  chosen,
  name,
  onChange,
}: {
  label: string;
  values: readonly string[];
  chosen: readonly string[];
  name: (value: string) => string;
  onChange: (chosen: string[]) => void;
}) {
  const t = useMessages(findMessages);
  const [query, setQuery] = useState("");
  const q = fold(query.trim());
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const show = () => {
    setOpen(true);
    // Where a browser has no modal dialog, the list still opens, in the page.
    if (dialog.current?.showModal) dialog.current.showModal();
    else dialog.current?.setAttribute("open", "");
  };
  const shut = () => {
    if (dialog.current?.open && dialog.current.close) dialog.current.close();
    else dialog.current?.removeAttribute("open");
    setOpen(false);
    setQuery("");
  };
  // Those kept come first, so that what is filtered on is in sight without a search.
  const matching = useMemo(
    () =>
      [
        ...values.filter((v) => chosen.includes(v)),
        ...values.filter((v) => !chosen.includes(v)),
      ].filter((v) => !q || fold(name(v)).includes(q)),
    [values, chosen, q, name],
  );
  return (
    <>
      <Button
        size="xs"
        variant={chosen.length ? "secondary" : "outline"}
        aria-haspopup="dialog"
        aria-label={`${label}: ${chosen.length ? chosen.map(name).join(", ") : t("allValues")}`}
        onClick={show}
      >
        <span className="max-w-40 truncate">
          {chosen.length === 0
            ? t("allValues")
            : chosen.length === 1
              ? name(chosen[0]!)
              : t("chosen", { n: chosen.length })}
        </span>
        <ChevronDownIcon />
      </Button>
      {/* The browser's own dialog: its focus trap and Escape, and no library in every widget's bundle. A click on its backdrop lands on the dialog itself. */}
      <dialog
        ref={dialog}
        aria-label={label}
        onClose={shut}
        onClick={(e) => e.target === e.currentTarget && shut()}
        className="m-auto w-80 max-w-[calc(100%-2rem)] rounded-lg border bg-popover p-0 text-popover-foreground shadow-lg backdrop:bg-black/40"
      >
        {open ? (
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-sm font-medium">{label}</h2>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t("close")}
                onClick={shut}
              >
                <XIcon />
              </Button>
            </div>
            <Input
              type="search"
              autoFocus
              aria-label={t("searchValues", { name: label })}
              placeholder={t("searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8"
            />
            <div
              role="group"
              aria-label={label}
              className="flex max-h-64 flex-col overflow-y-auto"
            >
              {matching.slice(0, VALUES_LISTED).map((v) => {
                const on = chosen.includes(v);
                return (
                  <Button
                    key={v}
                    size="sm"
                    variant="ghost"
                    aria-pressed={on}
                    className="justify-start"
                    onClick={() =>
                      onChange(
                        on ? chosen.filter((x) => x !== v) : [...chosen, v],
                      )
                    }
                  >
                    <CheckIcon className={on ? "" : "invisible"} />
                    <span className="truncate">{name(v)}</span>
                  </Button>
                );
              })}
              {matching.length === 0 ? (
                <p className="p-2 text-xs text-muted-foreground">
                  {t("noValue")}
                </p>
              ) : null}
            </div>
            {matching.length > VALUES_LISTED ? (
              <p className="text-xs text-muted-foreground">
                {t("moreValues", { n: matching.length - VALUES_LISTED })}
              </p>
            ) : null}
            {chosen.length ? (
              <Button
                size="xs"
                variant="ghost"
                className="self-start"
                onClick={() => onChange([])}
              >
                {t("allValues")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
