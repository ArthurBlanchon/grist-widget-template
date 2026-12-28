import { httpUrl, type GristColumnInfo } from "grist-widget-sdk"

/** A Text column Grist shows as a link (its HyperLink cell format). */
export function isHyperlink(column: GristColumnInfo | undefined): boolean {
  return column?.widgetOptions?.widget === "HyperLink"
}

/**
 * A cell as a link, or null: a HyperLink cell is its text then its URL ("Grist
 * https://getgrist.com"), the URL alone when it has no text; any other text
 * cell is a link when it is one http(s) URL. Only http(s) URLs (httpUrl),
 * a bare host in a HyperLink cell taken as https.
 */
export function linkOf(value: unknown, hyperlink: boolean): { text: string; url: string } | null {
  if (typeof value !== "string") return null
  const text = value.trim()
  if (!text) return null
  if (!hyperlink) {
    const url = /\s/.test(text) ? undefined : httpUrl(text)
    return url ? { text, url } : null
  }
  const target = text.split(/\s+/).at(-1)!
  const url = httpUrl(target) ?? (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(target) ? httpUrl(`https://${target}`) : undefined)
  return url ? { text: text.slice(0, -target.length).trim() || target, url } : null
}
