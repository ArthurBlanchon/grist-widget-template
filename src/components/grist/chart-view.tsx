import { useCallback, useState, type KeyboardEvent, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, DefaultZIndexes, Line, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, Scatter, ScatterChart, Text, Tooltip, useChartWidth, usePlotArea, XAxis, YAxis, ZIndexLayer } from "recharts"

import { cn } from "@/lib/utils"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"

import { chartMessages } from "@/components/grist/chart-messages"
import { chartColour, MAX_CATEGORIES, sliceColour, type ChartKind, type Datum } from "@/components/grist/series"

/** A series: its key in the data (`s0`, `s1`…), its name, and how it writes its numbers. */
export type Series = { key: string; name: string; text: (value: number) => string }

/** The chosen category, by its label, and what a click on one does, or Enter. */
export type Choice = { chosen: string | null; choose: (label: string) => void }

/** What a category says: each series' number there, a pie's slice its own. */
type Said = (d: Datum) => { key: string; name: string; value: string; colour: string }[]

/**
 * `text` writes the axis. The legend leaves the chart's bottom corners free, for a button. Given a `choice`, each category is a button.
 * One of several charts side by side takes the `domain` they share for its numbers' axis, and can leave the `legend` to one said for all.
 * `ticks` are the only numbers the axis names: the places of a column's choices.
 */
export function ChartView({ kind, data, series, text, choice, domain, ticks, legend: withLegend = true, className }: { kind: ChartKind; data: Datum[]; series: Series[]; text: (value: number) => string; choice?: Choice; domain?: readonly [number, number]; ticks?: readonly number[]; legend?: boolean; className?: string }) {
  const t = useMessages(chartMessages)
  const config: ChartConfig = Object.fromEntries(series.map((s, i) => [s.key, { label: s.name, color: chartColour(i) }]))
  const valueOf = (d: Datum, s: Series) => (d[s.key] === null ? "—" : s.text(Number(d[s.key])))
  // A pivot table: a row for each series, a column for each category, the numbers as the chart would draw them.
  if (kind === "table")
    return (
      <div className={cn("overflow-auto", className)} data-kind={kind}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t("chartData")}</caption>
          <thead className="sticky top-0 bg-background">
            <tr>
              <td className="border-b" />
              {data.map((d) => (
                <th key={d.label} scope="col" className="border-b px-2 py-1.5 text-right font-medium whitespace-nowrap">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {series.map((s, i) => (
              <tr key={s.key} className="hover:bg-muted/50">
                <th scope="row" className="border-b px-2 py-1.5 text-left font-medium whitespace-nowrap">
                  <span aria-hidden className="mr-1.5 inline-block size-2 rounded-xs" style={{ background: chartColour(i) }} />
                  {s.name}
                </th>
                {data.map((d) => (
                  <td key={d.label} className="border-b px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                    {valueOf(d, s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  const pie = kind === "pie"
  const drawn = pie ? slicesOf(data) : data
  const legend = pie ? drawn.map((d) => ({ name: d.label, value: valueOf(d, series[0]!), colour: String(d.fill) })) : series.map((s, i) => ({ name: s.name, value: undefined, colour: chartColour(i) }))
  const said: Said = (d) =>
    series.flatMap((s, i) => (d[s.key] === null || (pie && i) ? [] : { key: s.key, name: pie ? d.label : s.name, value: valueOf(d, s), colour: pie ? String(d.fill) : chartColour(i) }))
  const lying = (kind === "bar" || kind === "stacked") && data.some((d) => d.label.length > NAME)
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <ChartContainer config={config} className="aspect-auto min-h-0 w-full flex-1" data-kind={kind}>
        {chart({ kind, data: drawn, series, text, said, lying, domain, ticks, choose: choice?.choose, marks: choice && <Marks kind={kind} data={drawn} lying={lying} said={said} {...choice} /> })}
      </ChartContainer>
      {/* The table below says it to a screen reader. */}
      {withLegend ? (
        <ul aria-hidden className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-8 text-xs">
          {legend.map(({ name, value, colour }) => (
            <li key={name} className="flex min-w-0 items-center gap-1.5">
              <span className={cn("size-2 shrink-0 rounded-xs", pie && choice?.chosen != null && choice.chosen !== name && "opacity-30")} style={{ background: colour }} />
              <span className="truncate">{name}</span>
              <span className="whitespace-nowrap text-muted-foreground tabular-nums empty:hidden">{value}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {/* A table keeps its height whatever its class says: hidden by itself, it would make the page scroll. */}
      <div className="sr-only">
        <table>
          <caption>{t("chartData")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("chartCategory")}</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <th scope="row">{d.label}</th>
                {series.map((s) => (
                  <td key={s.key}>{valueOf(d, s)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** A point of a scatter: what it is of, where it stands on each axis, and its colour. */
export type Dot = { name: string; x: number; y: number; colour: string }
/** An axis of a scatter: its measure's name, how it writes its numbers, and the `domain` and `ticks` several charts share. */
export type DotAxis = { name: string; text: (value: number) => string; domain?: readonly [number, number]; ticks?: readonly number[] }

/** Points by two measures, each in its colour. Its legend names the colours, unless one is said for several charts; a table says the points to a screen reader. */
export function ScatterView({ dots, x, y, legend = true, className }: { dots: readonly Dot[]; x: DotAxis; y: DotAxis; legend?: boolean; className?: string }) {
  const t = useMessages(chartMessages)
  const colours = [...new Set(dots.map((dot) => dot.colour))]
  const axis = (one: DotAxis) => ({ type: "number", tickLine: false, axisLine: false, tickFormatter: one.text, name: one.name, ...(one.domain ? { domain: [...one.domain] } : null), ...(one.ticks ? { ticks: [...one.ticks], interval: 0 } : null) }) as const
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <ChartContainer config={{}} className="aspect-auto min-h-0 w-full flex-1" data-kind="scatter">
        <ScatterChart margin={MARGIN}>
          <CartesianGrid />
          <XAxis dataKey="x" {...axis(x)} />
          <YAxis dataKey="y" {...axis(y)} width="auto" />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => {
              const dot = payload[0]?.payload as Dot | undefined
              return active && dot ? (
                <Pointed
                  name={dot.name}
                  said={[
                    { key: "x", name: x.name, value: x.text(dot.x), colour: dot.colour },
                    { key: "y", name: y.name, value: y.text(dot.y), colour: dot.colour },
                  ]}
                />
              ) : null
            }}
          />
          {colours.map((colour) => (
            <Scatter key={colour} data={dots.filter((dot) => dot.colour === colour)} fill={colour} isAnimationActive={false} />
          ))}
        </ScatterChart>
      </ChartContainer>
      {legend && colours.length > 1 ? (
        <ul aria-hidden className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-8 text-xs">
          {dots.map((dot) => (
            <li key={dot.name} className="flex min-w-0 items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-xs" style={{ background: dot.colour }} />
              <span className="truncate">{dot.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="sr-only">
        <table>
          <caption>{t("chartData")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("chartCategory")}</th>
              <th scope="col">{x.name}</th>
              <th scope="col">{y.name}</th>
            </tr>
          </thead>
          <tbody>
            {dots.map((dot, i) => (
              <tr key={i}>
                <th scope="row">{dot.name}</th>
                <td>{x.text(dot.x)}</td>
                <td>{y.text(dot.y)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Room for the top label of the value axis: without it, Recharts leaves out the one below. */
const MARGIN = { top: 12 }

/** A pie's slices: a total over zero is drawn, in the next colour; another has neither. */
function slicesOf(data: Datum[]) {
  let drawn = 0
  return data.map((d) => ({ ...d, fill: Number(d.s0) > 0 ? sliceColour(drawn++) : "none" }))
}

function chart({ kind, data, series, text, said, lying, domain, ticks, choose, marks }: { kind: ChartKind; data: Datum[]; series: Series[]; text: (value: number) => string; said: Said; lying: boolean; domain?: readonly [number, number]; ticks?: readonly number[]; choose?: Choice["choose"]; marks: ReactNode }) {
  const tooltip = <Tooltip content={({ active, label, payload }) => (active && payload[0] ? <Pointed name={label} said={said(payload[0].payload as Datum)} /> : null)} />
  // Recharts' own keyboard moves the tooltip, and shows no focus.
  const own = { accessibilityLayer: !marks }
  const colour = (s: Series) => `var(--color-${s.key})`
  if (kind === "pie") {
    // The first series, a slice per label, from the top, clockwise: in the legend's order.
    return (
      <PieChart {...own}>
        {tooltip}
        <Pie data={data.filter((d) => d.fill !== "none")} dataKey="s0" nameKey="label" startAngle={90} endAngle={-270} innerRadius="50%" outerRadius="95%" stroke="var(--background)" strokeWidth={2} onClick={choose && ((slice) => choose((slice.payload as Datum).label))} className={cn(choose && "cursor-pointer")} />
        {marks}
      </PieChart>
    )
  }
  if (kind === "radar") {
    const names = data.some((d) => d.label.length * LETTER > AROUND.left) ? 8 : 12
    return (
      <RadarChart {...own} data={data} margin={AROUND} outerRadius="100%">
        {tooltip}
        <PolarGrid />
        <PolarAngleAxis dataKey="label" tick={(at) => <NameAround {...at} count={data.length} every={Math.ceil(data.length / names)} />} />
        {series.map((s) => (
          <Radar connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={colour(s)} fill={colour(s)} fillOpacity={0.15} />
        ))}
        {marks}
      </RadarChart>
    )
  }
  const bars = kind === "bar" || kind === "stacked"
  const few = data.length <= MAX_CATEGORIES
  const numbers = { type: "number", tickLine: false, axisLine: false, tickFormatter: text, ...(domain ? { domain: [...domain] } : null), ...(ticks ? { ticks: [...ticks], interval: 0 } : null) } as const
  // A bar chart draws lines too, each category in a band of its own; Recharts keeps areas out of it.
  const Chart = kind === "area" ? ComposedChart : BarChart
  return (
    <Chart data={data} margin={MARGIN} layout={lying ? "vertical" : "horizontal"} stackOffset="sign" {...own}>
      <CartesianGrid vertical={lying} horizontal={!lying} />
      {lying ? <XAxis {...numbers} /> : <YAxis {...numbers} width="auto" />}
      {lying ? <NamesBeside count={data.length} /> : <NamesBelow data={data} />}
      {tooltip}
      {series.map((s, i) => {
        const named = { dataKey: s.key, name: s.name, fill: colour(s) }
        // Combined: the first series as bars, the others as lines over them.
        if (bars || (kind === "combined" && i === 0)) {
          const shape = kind === "stacked" ? { stackId: "all", stroke: data.length > MAX_CATEGORIES ? undefined : "var(--background)" } : { radius: lying ? END.right : END.top }
          return <Bar key={s.key} {...named} {...shape} maxBarSize={kind === "bar" && series.length > 1 ? undefined : 40} />
        }
        // Drawn through a total it doesn't have (`connectNulls`): without a point on each number, nothing would say so.
        const line = { ...named, connectNulls: true, type: "monotone", stroke: colour(s), strokeWidth: 2, dot: (few || data.some((d) => d[s.key] === null)) && { r: few ? 3 : 2.5, fill: colour(s), fillOpacity: 1 } } as const
        return kind === "area" ? <Area key={s.key} {...line} fillOpacity={0.15} /> : <Line key={s.key} {...line} />
      })}
      {marks}
    </Chart>
  )
}

/** The rounded end of a bar that stands, or lies: its number's, never the axis's. */
const END: Record<"top" | "right", [number, number, number, number]> = { top: [4, 4, 0, 0], right: [0, 4, 4, 0] }
/** A name's longest, in letters, under a chart or around it; past it, bars lie down, their names beside them. */
const NAME = 24
/** A letter's width, and what a slanted name takes of the axis. */
const LETTER = 6.5
const SLANTED = 17
/** Recharts measures a name that it cuts in lines by its `style` only. */
const MEASURED = { fontSize: "var(--text-xs)" }
/** The room of the names around a radar: 12 at most, 8 when one takes two lines. */
const AROUND = { top: 32, right: 80, bottom: 32, left: 80 }

const cut = (name: string, letters: number) => (name.length > letters ? `${name.slice(0, Math.max(1, letters - 1)).trimEnd()}…` : name)

/** Whether a name fits on two lines of so many letters, cut between two words. */
const onTwoLines = (name: string, letters: number) => name.split(" ").some((_, i, words) => [words.slice(0, i), words.slice(i)].every((line) => line.join(" ").length < letters))

/**
 * The categories under the chart: side by side where all fit, on two lines if need be, else slanted, else one in so many. The tooltip has each name whole.
 * `useCallback`: Recharts lays the chart out again for a new function, which gives the axis its place, and the function again.
 */
function NamesBelow({ data }: { data: Datum[] }) {
  const { x, width } = usePlotArea() ?? { x: 0, width: 0 }
  const room = width / data.length
  const beside = Math.min(NAME, Math.max(...data.map((d) => d.label.length))) * LETTER < room
  // Two names on two lines need a gap to read as two.
  const line = room - 8
  const wrapped = !beside && data.every((d) => onTwoLines(cut(d.label, NAME), line / LETTER))
  const slanted = !beside && !wrapped && room > SLANTED
  // A slanted name goes back to the left: the first ones have less room.
  const short = useCallback((name: string, i: number) => cut(name, slanted ? Math.min(NAME, Math.floor((x + room * (i + 0.5)) / LETTER / Math.SQRT1_2)) : NAME), [slanted, x, room])
  const tick = useCallback(({ payload, ...at }: { payload: { value: string } }) => <Text {...at} width={line} maxLines={2} lineHeight="1.2em" style={MEASURED}>{cut(payload.value, NAME)}</Text>, [line])
  return (
    <XAxis
      dataKey="label"
      scale="band"
      tickLine={false}
      axisLine={false}
      height="auto"
      interval={beside || wrapped || slanted ? 0 : "equidistantPreserveStart"}
      {...(wrapped ? { tick } : {})}
      {...(slanted ? { angle: -45, textAnchor: "end" } : {})}
      tickFormatter={short}
    />
  )
}

/** The categories beside bars that lie: on up to half of the chart, all of them unless they would touch. */
function NamesBeside({ count }: { count: number }) {
  const { height } = usePlotArea() ?? { height: 0 }
  const letters = Math.floor((useChartWidth() ?? 0) / 2 / LETTER)
  const short = useCallback((name: string) => cut(name, letters), [letters])
  return <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width="auto" interval={height / count > 12 ? 0 : "equidistantPreserveStart"} minTickGap={0} tickFormatter={short} />
}

/** A category around a radar, on two lines at most: one in `every`, the last not beside the first. */
function NameAround({ x, y, index, payload, textAnchor, count, every }: { x: number | string; y: number | string; index: number; payload: { value: string }; textAnchor?: string; count: number; every: number }) {
  const width = useChartWidth() ?? 0
  if (index % every || index + every > count) return null
  const at = Number(x)
  return (
    <Text x={at} y={y} textAnchor={textAnchor as "start"} verticalAnchor={textAnchor !== "middle" ? "middle" : index ? "start" : "end"} width={textAnchor === "start" ? width - at : textAnchor === "end" ? at : width / 3} maxLines={2} style={MEASURED} className="recharts-polar-angle-axis-tick-value">
      {payload.value}
    </Text>
  )
}

type Room = { x: number; y: number; width: number; height: number }
/** A category's part of the chart, and the chart's corner away from it. */
type Mark = { outline: string; right: boolean; low: boolean }

const box = ({ x, y, width, height }: Room) => `M${x} ${y}h${width}v${height}h${-width}z`

/** A slice of the plot's circle, from one share of the turn to another, clockwise from the top. */
function slice({ x, y, width, height }: Room, from: number, to: number): Mark {
  const [cx, cy, r] = [x + width / 2, y + height / 2, Math.min(width, height) / 2]
  const [across, up] = [(share: number) => Math.sin(2 * Math.PI * share), (share: number) => Math.cos(2 * Math.PI * share)]
  const edge = (share: number) => `${cx + r * across(share)} ${cy - r * up(share)}`
  // A whole turn would end where it starts, and draw nothing.
  const outline = `M${cx} ${cy}L${edge(from)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${edge(Math.min(to, from + 0.9999))}z`
  return { outline, right: across((from + to) / 2) < 0, low: up((from + to) / 2) > 0 }
}

/**
 * The categories as buttons over the chart, each on its whole part of it, for
 * the pointer and the keyboard: one is in the tab order, the arrows go to the
 * others, and the numbers of the one with the focus show away from it. A veil
 * lies on all but the chosen one.
 */
function Marks({ kind, data, lying, said, chosen, choose }: Choice & { kind: ChartKind; data: Datum[]; lying: boolean; said: Said }) {
  const t = useMessages(chartMessages)
  const plot = usePlotArea()
  const [at, setAt] = useState<string | null>(null)
  if (!plot) return null
  const [pie, round] = [kind === "pie", kind === "pie" || kind === "radar"]
  const drawn = pie ? data.filter((d) => d.fill !== "none") : data
  /** The pie's total, up to a slice. */
  const upTo = (n: number) => drawn.slice(0, n).reduce((sum, d) => sum + Number(d.s0), 0)
  const marks = drawn.map((_, i): Mark => {
    if (pie) return slice(plot, upTo(i) / upTo(drawn.length), upTo(i + 1) / upTo(drawn.length))
    if (round) return slice(plot, (i - 0.5) / drawn.length, (i + 0.5) / drawn.length)
    const [width, height] = [plot.width / drawn.length, plot.height / drawn.length]
    const early = i < drawn.length / 2
    return lying ? { outline: box({ ...plot, y: plot.y + i * height, height }), right: true, low: early } : { outline: box({ ...plot, x: plot.x + i * width, width }), right: early, low: false }
  })
  const place = (label: string | null) => drawn.findIndex((d) => d.label === label)
  const [pointed, tabbed] = [place(at), Math.max(0, place(at ?? chosen))]
  const onKeyDown = (e: KeyboardEvent<SVGPathElement>, i: number) => {
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: drawn.length - 1 }[e.key]
    if (e.key === "Enter" || e.key === " ") choose(drawn[i]!.label)
    else if (to === undefined) return
    else (e.currentTarget.parentElement!.children[to] as SVGElement | undefined)?.focus()
    e.preventDefault()
  }
  return (
    <ZIndexLayer zIndex={DefaultZIndexes.label}>
      {chosen === null ? null : <path d={(round ? slice(plot, 0, 1).outline : box(plot)) + (marks[place(chosen)]?.outline ?? "")} fillRule="evenodd" className="pointer-events-none fill-background/75" />}
      <g role="group" aria-label={t("chartChoose")}>
        {drawn.map((d, i) => (
          <path
            key={d.label}
            d={marks[i]!.outline}
            role="button"
            tabIndex={i === tabbed ? 0 : -1}
            aria-pressed={d.label === chosen}
            aria-label={[pie ? [] : d.label, ...said(d).map(({ name, value }) => `${name} ${value}`)].flat().join(", ")}
            onClick={() => choose(d.label)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onFocus={(e) => setAt(e.currentTarget.matches(":focus-visible") ? d.label : null)}
            onBlur={() => setAt(null)}
            // A pie's slices keep the pointer: its tooltip is theirs.
            className={cn("fill-transparent outline-none focus-visible:stroke-ring focus-visible:stroke-2", pie ? "pointer-events-none" : "cursor-pointer")}
          />
        ))}
      </g>
      {pointed < 0 ? null : (
        <foreignObject width="100%" height="100%" className="pointer-events-none">
          <div className={cn("flex h-full", marks[pointed]!.low ? "items-end" : "items-start", marks[pointed]!.right && "justify-end")}>
            <Pointed name={pie ? undefined : drawn[pointed]!.label} said={said(drawn[pointed]!)} />
          </div>
        </foreignObject>
      )}
    </ZIndexLayer>
  )
}

/** What the pointer or the keyboard is on: a category, and each series' number there. */
function Pointed({ name, said }: { name?: ReactNode; said: ReturnType<Said> }) {
  return (
    <div className="flex max-w-xs min-w-32 flex-col gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
      {name == null ? null : <p className="font-medium wrap-anywhere">{name}</p>}
      {said.map((s) => (
        <p key={s.key} className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-xs" style={{ background: s.colour }} />
          <span className="text-muted-foreground wrap-anywhere">{s.name}</span>
          <span className="ml-auto font-medium text-foreground tabular-nums">{s.value}</span>
        </p>
      ))}
    </div>
  )
}
