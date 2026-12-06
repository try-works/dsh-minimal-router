import { r as SeriesStyle, t as ChartTheme } from "../theme-B_5IRN3Z.mjs";
import { i as CartesianLayout, n as AxisTick } from "../layout-Dxn4ZwCH.mjs";
import { n as HistogramBin, s as ProjectedDatum } from "../cartesian-CgtS0pdy.mjs";
import { Cell } from "../chart/cells.mjs";
import { HexBin } from "../math/bin2d.mjs";
import { Component, Mount, View } from "effect/ui";
import { Html } from "effect/ui/html";

//#region src/effect-ui/cartesian.d.ts
type ChartFrameOptions<M> = Readonly<{
  layout: CartesianLayout;
  title: string;
  description: string;
  theme: ChartTheme;
  interactive?: boolean;
  onMount?: Mount.Issued<M | Component.Noop, never, unknown, never>;
  onKeyDown?: (key: string) => M | undefined;
}>;
/** Draw the SVG shell around caller-owned Cartesian layers and interaction. */
declare function chartFrame<M>(h: Html.H<M>, {
  layout: {
    frame
  },
  title,
  description,
  theme,
  interactive,
  onMount,
  onKeyDown
}: ChartFrameOptions<M>, children: ReadonlyArray<View.Input<M>>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type GridOptions = Readonly<{
  layout: CartesianLayout;
  xTicks: ReadonlyArray<AxisTick>;
  yTicks: ReadonlyArray<AxisTick>;
  theme: ChartTheme;
}>;
declare function grid<M>(h: Html.H<M>, {
  layout: {
    plot
  },
  xTicks,
  yTicks,
  theme
}: GridOptions): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type AxisOptions = Readonly<{
  layout: CartesianLayout;
  orientation: 'bottom' | 'left';
  ticks: ReadonlyArray<AxisTick>;
  label: string;
  format?: (value: number) => string;
  theme: ChartTheme;
}>;
declare function axis<M>(h: Html.H<M>, {
  layout: {
    plot,
    frame
  },
  orientation,
  ticks,
  label,
  format,
  theme
}: AxisOptions): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type DataTableOptions = Readonly<{
  caption: string;
  headers: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<string>>;
}>;
declare function dataTable<M>(h: Html.H<M>, {
  caption,
  headers,
  rows
}: DataTableOptions): Html.Element<M, never, Html.Events, HTMLElementTagNameMap, "table">;
type LineSeriesOptions = Readonly<{
  path: string;
  style: SeriesStyle;
}>;
/** Draws a projected line using the resolved series style. */
declare function lineSeries<M>(h: Html.H<M>, {
  path,
  style
}: LineSeriesOptions): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type PointSeriesOptions<T, M> = Readonly<{
  points: ReadonlyArray<ProjectedDatum<T>>;
  styleFor: (point: ProjectedDatum<T>) => SeriesStyle;
  labelFor: (datum: T) => string;
  activeKey: string | null;
  onInspect?: (key: string) => M;
}>;
/** Draws keyed symbols without creating a tab stop for every datum. */
declare function pointSeries<T, M>(h: Html.H<M>, {
  points,
  styleFor,
  labelFor,
  activeKey,
  onInspect
}: PointSeriesOptions<T, M>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type HexSeriesOptions<T> = Readonly<{
  bins: ReadonlyArray<HexBin<T>>;
  radius: number;
  fillFor: (bin: HexBin<T>) => string;
  labelFor: (bin: HexBin<T>) => string;
}>;
/** Draws hexagonal bins at their projected centres with native SVG tooltips. */
declare function hexSeries<T, M>(h: Html.H<M>, {
  bins,
  radius,
  fillFor,
  labelFor
}: HexSeriesOptions<T>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type BarSeriesOptions<T> = Readonly<{
  bins: ReadonlyArray<HistogramBin<T>>;
  styleFor: (bin: HistogramBin<T>) => SeriesStyle;
  labelFor: (bin: HistogramBin<T>) => string;
}>;
/** Renders histogram bins with their source interval and count available to the host. */
declare function barSeries<T, M>(h: Html.H<M>, {
  bins,
  styleFor,
  labelFor
}: BarSeriesOptions<T>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type CellSeriesOptions<T, M> = Readonly<{
  cells: ReadonlyArray<Cell<T>>;
  fillFor: (cell: Cell<T>) => string;
  labelFor: (datum: T) => string;
  activeKey?: string | null;
  onInspect?: (key: string) => M;
}>;
/** Renders titled heatmap cells and reports the keys of inspected cells. */
declare function cellSeries<T, M>(h: Html.H<M>, {
  cells,
  fillFor,
  labelFor,
  activeKey,
  onInspect
}: CellSeriesOptions<T, M>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type AnnotationOptions = Readonly<{
  layout: CartesianLayout;
  axis: 'x' | 'y';
  value: number;
  label: string;
  style: SeriesStyle;
}>;
/** Draws a labelled rule on the same scale as the marks. */
declare function annotation<M>(h: Html.H<M>, {
  layout,
  axis,
  value,
  label,
  style
}: AnnotationOptions): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type TooltipContext<T> = Readonly<{
  datum: T;
  x: number;
  y: number;
  style: SeriesStyle;
}>;
type TooltipOptions<T, M> = Readonly<{
  point: ProjectedDatum<T>;
  style: SeriesStyle;
  theme: ChartTheme;
  render?: (context: TooltipContext<T>, h: Html.H<M>) => View.Content<M>;
}>;
/** Draws an inspected point's tooltip from the original datum. */
declare function tooltip<T, M>(h: Html.H<M>, {
  point,
  style,
  theme,
  render
}: TooltipOptions<T, M>): View.Content<M, never> | View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
type LegendEntry = Readonly<{
  key: string;
  label: string;
  style: SeriesStyle;
}>;
type LegendOptions = Readonly<{
  entries: ReadonlyArray<LegendEntry>;
  theme: ChartTheme;
}>;
/** Renders shape and colour swatches with text labels. */
declare function legend<M>(h: Html.H<M>, {
  entries,
  theme
}: LegendOptions): Html.Element<M, never, Html.Events, HTMLElementTagNameMap, "ul">;
//#endregion
export { AnnotationOptions, AxisOptions, BarSeriesOptions, CellSeriesOptions, ChartFrameOptions, DataTableOptions, GridOptions, HexSeriesOptions, LegendEntry, LegendOptions, LineSeriesOptions, PointSeriesOptions, TooltipContext, TooltipOptions, annotation, axis, barSeries, cellSeries, chartFrame, dataTable, grid, hexSeries, legend, lineSeries, pointSeries, tooltip };