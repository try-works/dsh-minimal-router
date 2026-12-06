/**
 * Run 40 (DEC-40-01): telemetry charts rendered as static SVG through the vendored
 * foldkit-viz (vendor/foldkit-viz, pinned by SHA-256 in vendor/VENDOR.json).
 *
 * Only the framework-agnostic subpaths are imported - `plot` and `svg/plot` - so the
 * library's effect peers never load. Colours are the app's own tokens, passed through
 * the mark channels, so a chart cannot drift from the design system.
 */
import { compilePlot, plotTable } from "@opsydyn/foldkit-viz/plot"
import { plotHtml } from "@opsydyn/foldkit-viz/svg/plot"



/**
 * The chart colours, copied from packages/ui/src/tokens.ts (--color-ink, --color-disabled,
 * --color-danger). A test asserts they equal the tokens, so a token change that forgets
 * the charts fails the suite instead of drifting silently.
 */
export const CHART_COLOURS = Object.freeze({
  data: "#111111",
  quiet: "#D6D6D3",
  threshold: "#B4261A"
})

export type BandRow = Readonly<{ band: string; count: number }>

export type ChartOptions = Readonly<{
  width?: number
  height?: number
  title?: string
  xLabel?: string
  yLabel?: string
  /** Draw the floor rule at this value (the floor gate in requests-per-band charts). */
  threshold?: number | null
}>

const specOf = (rows: ReadonlyArray<BandRow>, options: ChartOptions) => ({
  width: options.width ?? 420,
  height: options.height ?? 180,
  title: options.title ?? "",
  data: rows.map((row) => ({ band: row.band, count: row.count })),
  x: { label: options.xLabel ?? "" },
  y: { label: options.yLabel ?? "" },
  marks: [
    { mark: "bar" as const, x: "band", y: "count", fill: { value: CHART_COLOURS.data } },
    ...(options.threshold === undefined || options.threshold === null
      ? []
      : [{ mark: "rule" as const, y: { value: options.threshold }, stroke: { value: CHART_COLOURS.threshold } }])
  ]
})

/**
 * Render one band chart to SVG. Returns the full figure markup, which carries an
 * accessible summary and a data table, so a screen reader gets the numbers even when
 * the SVG is decorative.
 */
export const renderBandChart = (rows: ReadonlyArray<BandRow>, options: ChartOptions = {}): string => {
  if (rows.length === 0) return ""
  const spec = specOf(rows, options)
  return plotHtml(compilePlot(spec), { summary: true, table: plotTable(spec) })
}

/** True when the rendered markup is a real chart rather than an empty or failed render. */
export const isChartMarkup = (html: string): boolean => html.includes("<svg") && html.includes("</svg>") && html.length > 400
