import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { CameraIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import SlideDialog from "@/components/grist/slide-dialog"
import { slideMessages } from "@/components/grist/slide-messages"

type SlideButtonProps = {
  /** The slide's title, and the line beside it (a count, a period), until the person changes them; a function is asked at the click, as the content is. */
  title: string
  about?: string | (() => string)
  /** What the content takes to be drawn for good (an animation), in milliseconds. */
  settle?: number
  /** What the person can choose in the dialog, for this widget's slide: a switch each, or a list where it has `of`. */
  options?: readonly SlideOption[]
  /** The content, asked for at the click: as the widget is then. With `options`, a function of what they are set to. */
  children: () => ReactNode | ((chosen: SlideChosen) => ReactNode)
}

/** A choice of the widget's own in the dialog: on or off, or one of `of`. It starts on `first`. */
export type SlideOption = { id: string; label: string } & ({ first: boolean; of?: undefined } | { first: string; of: readonly { value: string; label: string }[] })
/** What each option is set to, by its id. */
export type SlideChosen = Readonly<Record<string, boolean | string>>

const NONE: readonly SlideOption[] = []

/** What the person has set in the dialog, as plain data: the slide is drawn from the widget's content and this alone. */
export type SlideState = { title: string; about: string; day: boolean; chosen: SlideChosen }

/** A slide as it starts: the widget's content of the click, and what the person can change in the dialog. */
export type SlideStart = { drawn: ReactNode | ((chosen: SlideChosen) => ReactNode); made: Date; title: string; about: string; options: readonly SlideOption[] }

export function SlideButton({ title, about, settle = 150, options = NONE, children }: SlideButtonProps) {
  const t = useMessages(slideMessages)
  const [start, setStart] = useState<SlideStart | null>(null)
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("image")}
        title={t("imageHint")}
        onClick={() => setStart({ drawn: children(), made: new Date(), title, about: (typeof about === "function" ? about() : about) ?? "", options })}
      >
        <CameraIcon />
      </Button>
      {start ? <SlideDialog start={start} settle={settle} onClose={() => setStart(null)} /> : null}
    </>
  )
}

/** What a slide leaves out, in its words: "+ 12 more". */
export function SlideMore({ n, className }: { n: number; className?: string }) {
  const t = useMessages(slideMessages)
  return n > 0 ? <p className={className ?? "text-sm text-muted-foreground"}>{t("more", { n })}</p> : null
}

/** What the slide's colours say, under its content: each one once, in the order given. */
export function SlideLegend({ entries }: { entries: readonly { name: string; colour: string }[] }) {
  const once = [...new Map(entries.map((entry) => [entry.name, entry])).values()]
  return once.length ? (
    <ul data-slide-legend="" className="flex flex-wrap gap-x-5 gap-y-1 pt-2 text-sm">
      {once.map(({ name, colour }) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-xs" style={{ background: colour }} />
          {name}
        </li>
      ))}
    </ul>
  ) : null
}

/** The room "+ n more" takes under a list, in CSS pixels: a computed size, not a style. */
const MORE_LINE = 28

/**
 * A list of the widget's own pieces (its real cards, its real rows) on a
 * slide, one under another: those that fit whole in the height the list is
 * given, then how many are left out. What a piece shows is the widget's
 * business: the slide only measures it, so a piece that changes there changes
 * here. `total` counts the pieces the widget did not hand over.
 */
export function SlideFit({ children, total, className }: { children: ReactNode; total?: number; className?: string }) {
  const pieces = Children.toArray(children)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // How many fit, and where the last of them ends: all of them until measured.
  const [fit, setFit] = useState<{ n: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const room = box.current!.clientHeight
      const ends = [...list.current!.children].map((piece) => (piece as HTMLElement).offsetTop + (piece as HTMLElement).offsetHeight)
      const last = ends.at(-1) ?? 0
      const whole = last <= room && (total ?? ends.length) <= ends.length
      const n = whole ? ends.length : ends.filter((end) => end + MORE_LINE <= room).length
      const next = whole || room === 0 ? null : { n, height: ends[n - 1] ?? 0 }
      setFit((now) => (now?.n === next?.n && now?.height === next?.height ? now : next))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    // The room changes with the slide's other lines (a legend, the day); a piece, with what it loads.
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    for (const piece of list.current!.children) observer.observe(piece)
    return () => observer.disconnect()
  }, [pieces.length, total])
  const n = fit?.n ?? pieces.length
  return (
    <div ref={box} className={`flex min-h-0 flex-1 flex-col ${className ?? ""}`}>
      {/* All of them stay drawn, to be measured again: past the last that fits, out of sight. */}
      <div ref={list} data-slide-fit={n} className="relative flex shrink-0 flex-col gap-2 overflow-hidden" style={fit ? { height: fit.height } : undefined}>
        {pieces.map((piece, i) => (
          <div key={i} className={`shrink-0 ${i < n ? "" : "invisible"}`}>
            {piece}
          </div>
        ))}
      </div>
      <SlideMore n={(total ?? pieces.length) - n} className="px-1 pt-2 text-sm text-muted-foreground" />
    </div>
  )
}

/**
 * The widget's content on a slide, smaller where it has more to show than the slide's width holds:
 * drawn in a room `1 / by` times the slide's (by: 1 or less), then reduced to it. Everything is
 * there, as small as it takes. Nothing is measured: the widget says by how much, from what it shows.
 */
export function SlideScale({ by, children }: { by: number; children: ReactNode }) {
  return (
    <div className="relative min-h-0 flex-1">
      <div data-slide-scale={by} className="absolute top-0 left-0 flex origin-top-left flex-col" style={{ width: `${100 / by}%`, height: `${100 / by}%`, transform: `scale(${by})` }}>
        {children}
      </div>
    </div>
  )
}
