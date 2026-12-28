import { gristDocumentSettings, gristInputText } from "grist-widget-sdk"

/** The day it is on this computer at that moment: the person's own. */
export const dayOf = (date: Date): string => [String(date.getFullYear()).padStart(4, "0"), ...[date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0"))].join("-")

/** The day and time it is on the document's clock, the one Grist's formulas have. This computer's where Grist doesn't say. */
export function now(): string {
  const timezone = gristDocumentSettings()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  return gristInputText({ type: `DateTime:${timezone}` }, new Date()).slice(0, 16)
}

/** The day it is there. */
export const today = (): string => now().slice(0, 10)
