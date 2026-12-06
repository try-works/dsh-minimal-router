import { t as PlotTable } from "./describe-AfQgdIB6.mjs";

//#region src/plot/render.d.ts
type PlotPalette = Readonly<{
  /** Axis labels and facet headings. */text: string; /** Tick labels. */
  mutedText: string;
  grid: string;
  axis: string;
  fontFamily: string;
  labelSize: number;
  /**
   * Painted behind a standalone SVG or image. A page owns its own background,
   * so plotChart ignores it. Every ChartTheme has one.
   */
  background?: string;
}>;
/** Neutral defaults built on currentColor, so a plot follows the page's text colour. */
declare const currentColorPalette: PlotPalette;
/**
 * Interaction drawn over a plot without recompiling it, in plot pixels: the
 * parent computes positions from the pointer and passes them in.
 */
type PlotOverlay = Readonly<{
  /** Lines through a point, across the facet that holds it. */crosshair?: Readonly<{
    x: number;
    y: number;
  }>; /** A ring around a point, such as the nearest mark under the pointer. */
  ring?: Readonly<{
    x: number;
    y: number;
    r: number;
  }>; /** A band across a facet's full height, such as a brushed range. */
  brush?: Readonly<{
    x0: number;
    x1: number;
    facet?: string;
  }>;
  color?: string;
}>;
/** Accessible extras: a summary of what the chart shows, and its data as a table. */
type AccessibleOptions = Readonly<{
  /** Add `describePlot`'s plain-language summary to the chart's description. */summary?: boolean; /** A visually hidden table of the data, such as `plotTable(spec)`. */
  table?: PlotTable; /** Layer tables, such as `plotTables(spec, geometry)`. Takes precedence over `table`. */
  tables?: ReadonlyArray<PlotTable>;
}>;
type PlotChartOptions = Readonly<{
  palette?: PlotPalette;
  legend?: boolean;
  overlay?: PlotOverlay;
}> & AccessibleOptions;
//#endregion
export { currentColorPalette as i, PlotOverlay as n, PlotPalette as r, PlotChartOptions as t };