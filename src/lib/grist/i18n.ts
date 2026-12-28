import type { GristMessages } from "grist-widget-sdk"

export const LOCALES = ["en", "fr"] as const

/** Both dictionaries, French typed against the English keys. */
export function defineMessages<K extends string>(messages: {
  en: GristMessages<K>
  fr: NoInfer<GristMessages<K>>
}): Readonly<Record<(typeof LOCALES)[number], GristMessages<K>>> {
  return messages
}
