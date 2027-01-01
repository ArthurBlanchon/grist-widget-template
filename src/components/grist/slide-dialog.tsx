import { useEffect, useId, useRef, useState } from "react"

import { useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"

import type { SlideStart, SlideState } from "@/components/grist/slide"
import { slideMessages } from "@/components/grist/slide-messages"

/** A slide's size in CSS pixels, and how many image pixels each makes: computed sizes, not styles. */
const SLIDE = { width: 1280, height: 720 }
const SHARP = 2.5

export default function SlideDialog({ start, settle, onClose }: { start: SlideStart; settle: number; onClose: () => void }) {
  const t = useMessages(slideMessages)
  const locale = useWidgetLanguage()
  const id = useId()
  const [slide, setSlide] = useState<SlideState>({ title: start.title, about: start.about, day: true, chosen: Object.fromEntries(start.options.map((option) => [option.id, option.first])) })
  // Drawn for good (an animation over), and no image being made of it: it can be saved.
  const [settled, setSettled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<"failed" | "notCopied" | "copied" | null>(null)
  const page = useRef<HTMLDivElement>(null)
  // The page to the scale of its frame in the dialog.
  const frame = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const measure = () => setScale(frame.current!.clientWidth / SLIDE.width)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), settle)
    return () => clearTimeout(timer)
  }, [settle])
  const box = useRef<HTMLDialogElement>(null)
  // Over the page, the focus kept in it, Escape closing it: the browser's own modal.
  useEffect(() => {
    const dialog = box.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute("open", "")
  }, [])

  const change = (to: Partial<SlideState>) => {
    setSaid(null)
    setSlide((now) => ({ ...now, ...to }))
  }
  /** The page as it is now, as an image: what is said if it can't be made. */
  const image = () => {
    setBusy(true)
    setSaid(null)
    return toPng(page.current!).finally(() => setBusy(false))
  }
  const download = () =>
    image().then(
      (png) => {
        const url = URL.createObjectURL(png)
        const a = document.createElement("a")
        a.href = url
        a.download = `${slide.title.trim() || start.title}.png`
        a.click()
        URL.revokeObjectURL(url)
      },
      () => setSaid("failed"),
    )
  // The image is given as a promise: the browser takes the copy at the click, and waits for it.
  const copy = () =>
    navigator.clipboard.write([new ClipboardItem({ "image/png": image() })]).then(
      () => setSaid("copied"),
      () => setSaid("notCopied"),
    )

  return (
    <>
      <dialog
        ref={box}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-hint`}
        onClose={onClose}
        // A press on what lies around it closes it.
        onClick={(e) => (e.target === e.currentTarget ? onClose() : undefined)}
        className="m-auto max-h-svh w-full max-w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-popover p-0 text-sm text-popover-foreground ring-1 ring-foreground/10 backdrop:bg-black/10 sm:max-w-3xl"
      >
        <div className="relative flex flex-col gap-4 p-4">
          <Button type="button" size="icon-sm" variant="ghost" className="absolute top-2 right-2" aria-label={t("close")} onClick={onClose}>
            <XIcon />
          </Button>
          <div className="flex flex-col gap-1 pr-8">
            <h2 id={`${id}-name`} className="text-base font-medium">
              {t("dialogTitle")}
            </h2>
            <p id={`${id}-hint`} className="text-muted-foreground">
              {t("dialogHint")}
            </p>
          </div>
            {/* The page itself, to scale: an image of it is made only to save it. */}
            <div ref={frame} role="img" aria-label={t("preview")} className="relative aspect-video overflow-hidden rounded-lg border">
              <div aria-hidden className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ transform: `scale(${scale})` }}>
                <div ref={page} data-slide="" style={SLIDE} className="flex flex-col gap-5 overflow-hidden bg-background p-12 text-foreground">
                <div className="flex items-baseline gap-4 empty:hidden">
                  {slide.title.trim() ? <h1 className="text-3xl font-semibold">{slide.title}</h1> : null}
                  {slide.about.trim() ? <p className="text-base text-muted-foreground">{slide.about}</p> : null}
                </div>
                <div className="flex min-h-0 flex-1 flex-col text-base">{typeof start.drawn === "function" ? start.drawn(slide.chosen) : start.drawn}</div>
                {slide.day ? <p className="text-sm text-muted-foreground">{start.made.toLocaleDateString(locale, { dateStyle: "long" })}</p> : null}
              </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label htmlFor={`${id}-title`} className="grid gap-1 text-xs font-medium">
                {t("title")}
                <Input id={`${id}-title`} value={slide.title} onChange={(e) => change({ title: e.target.value })} />
              </label>
              <label htmlFor={`${id}-about`} className="grid gap-1 text-xs font-medium">
                {t("about")}
                <Input id={`${id}-about`} value={slide.about} onChange={(e) => change({ about: e.target.value })} />
              </label>
              {start.options.map((option) =>
                option.of ? (
                  <label key={option.id} htmlFor={`${id}-${option.id}`} className="grid gap-1 text-xs font-medium">
                    {option.label}
                    <NativeSelect id={`${id}-${option.id}`} value={String(slide.chosen[option.id])} onChange={(e) => change({ chosen: { ...slide.chosen, [option.id]: e.target.value } })}>
                      {option.of.map(({ value, label }) => (
                        <NativeSelectOption key={value} value={value}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                ) : null,
              )}
              {/* Not in a label: a press on one would reach the switch twice, and leave it as it was. */}
              {[{ id: "day", label: t("day"), on: slide.day, set: (day: boolean) => change({ day }) }, ...start.options.flatMap((option) => (option.of ? [] : [{ id: option.id, label: option.label, on: slide.chosen[option.id] === true, set: (on: boolean) => change({ chosen: { ...slide.chosen, [option.id]: on } }) }]))].map(
                ({ id: name, label, on, set }) => (
                  <div key={name} className="flex items-center gap-2 text-xs font-medium">
                    <Switch size="sm" aria-labelledby={`${id}-${name}`} checked={on} onCheckedChange={set} />
                    <span id={`${id}-${name}`}>{label}</span>
                  </div>
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {busy ? (
                <p role="status" className="mr-auto text-xs text-muted-foreground">
                  {t("drawing")}
                </p>
              ) : said ? (
                <p role={said === "copied" ? "status" : "alert"} className={`mr-auto text-xs ${said === "copied" ? "text-muted-foreground" : "text-destructive"}`}>
                  {t(said)}
                </p>
              ) : null}
              <Button variant="outline" disabled={!settled || busy} onClick={() => void copy()}>
                {t("copy")}
              </Button>
              <Button disabled={!settled || busy} onClick={() => void download()}>
                {t("download")}
              </Button>
            </div>
        </div>
      </dialog>
    </>
  )
}

/** A slide's page as a PNG, at the slide's size: the dialog's, and whoever else holds a page drawn. */
export async function toPng(page: HTMLElement): Promise<Blob> {
  const copy = page.cloneNode(true) as HTMLElement
  const [from, to] = [[page, ...page.querySelectorAll<HTMLElement>("*")], [copy, ...copy.querySelectorAll<HTMLElement>("*")]]
  from.forEach((el, i) => {
    const style = getComputedStyle(el)
    for (const name of style) to[i]!.style.setProperty(name, style.getPropertyValue(name))
    // An image's letters are a hair wider than the page's: what holds on one line there stays on one line here.
    if (style.flexWrap === "wrap" && new Set([...el.children].map((child) => (child as HTMLElement).offsetTop)).size <= 1) to[i]!.style.flexWrap = "nowrap"
    if (el.childElementCount === 0 && el.textContent && oneLine(el)) to[i]!.style.whiteSpace = "nowrap"
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE.width}" height="${SLIDE.height}"><foreignObject width="100%" height="100%"><style>${await fonts()}</style>${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = SLIDE.width * SHARP
  canvas.height = SLIDE.height * SHARP
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((done, failed) => canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("no image"))), "image/png"))
}

/** Whether an element's text is on one line. */
function oneLine(el: HTMLElement): boolean {
  const range = document.createRange()
  range.selectNodeContents(el)
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size <= 1
}

const bare = (family: string) => family.replaceAll(/['"]/g, "")

/** The fonts the page has loaded, as `@font-face` rules that hold their files: an image can't fetch them. */
async function fonts(): Promise<string> {
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${bare(f.family)}|${f.unicodeRange}`))
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
    } catch {
      // Another origin's sheet can't be read.
      return []
    }
  })
  const held = rules
    .filter((rule) => loaded.has(`${bare(rule.style.getPropertyValue("font-family"))}|${rule.style.getPropertyValue("unicode-range")}`))
    .map(async (rule) => {
      const src = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1]
      if (!src) return ""
      const file = await (await fetch(new URL(src, rule.parentStyleSheet?.href ?? location.href))).blob()
      const data = await new Promise<string>((done) => {
        const reader = new FileReader()
        reader.onload = () => done(String(reader.result))
        reader.readAsDataURL(file)
      })
      return rule.cssText.replace(/src:[^;]+;/, `src: url("${data}");`)
    })
  return (await Promise.all(held)).join("\n")
}
