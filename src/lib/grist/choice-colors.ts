import { normalizeGristChoiceListEntries } from "grist-widget-sdk"

/**
 * A Choice column's own colours, as set in Grist (Gantt, Kanban board). They
 * are data, used as they are once checked to be a colour; everything else a
 * widget colours comes from the shared theme.
 */

export type ChoiceStyle = { fillColor?: string; textColor?: string }

/** Each choice's colours, from the column's settings in Grist. */
export function choiceStyles(widgetOptions: Record<string, unknown> | undefined): Map<string, ChoiceStyle> {
  const map = new Map<string, ChoiceStyle>()
  for (const entry of normalizeGristChoiceListEntries(widgetOptions)) {
    map.set(entry.value, { fillColor: cssColor(entry.fillColor) ?? undefined, textColor: cssColor(entry.textColor) ?? undefined })
  }
  return map
}

/** A colour Grist stores (`#RRGGBB`), accepted only in a form CSS reads safely. */
export function cssColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const v = value.trim()
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : null
}

/** Black or white, whichever reads on `hex`. */
export function readableOn(hex: string): string {
  const h = hex.slice(1)
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16))
  const luminance = (0.299 * r! + 0.587 * g! + 0.114 * b!) / 255
  return luminance > 0.62 ? "black" : "white"
}

/** A choice's colours to show it with, its text colour readable on its fill; none without a fill. */
export function choiceColors(style: ChoiceStyle | undefined): { backgroundColor: string; color: string } | undefined {
  if (!style?.fillColor) return undefined
  return { backgroundColor: style.fillColor, color: style.textColor ?? readableOn(style.fillColor) }
}

/** A Grist colour made see-through, `opacity` from 0 to 1: a tint behind content (`#RRGGBBAA`). */
export function tint(hex: string, opacity: number): string {
  const h = hex.slice(1)
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)
  const alpha = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
  return `#${full}${alpha.toString(16).padStart(2, "0")}`
}
