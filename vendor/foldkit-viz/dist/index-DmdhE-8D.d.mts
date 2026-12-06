import { F as PlotSpec, L as PlotValueFormat, M as PlotAxis, N as PlotData, P as PlotGeometry, R as PolarGeometry, W as Row, d as Column, f as ColumnTable, g as FacetGeometry, rt as Value, u as ColorScaleSpec, x as Highlight, z as PositionScaleSpec } from "./types-HEoq4Hki.mjs";

//#region src/plot/append.d.ts
type ColumnStore = Readonly<{
  /** Adds a chunk with the store's columns, and returns the table of every row so far. */append: (chunk: PlotData) => ColumnTable; /** The table of every row so far. */
  table: () => ColumnTable;
}>;
/**
 * A column table that grows chunk by chunk. Numeric columns live in buffers
 * that double, so an append copies only the chunk; each table is a view of the
 * rows so far, which later appends leave unchanged. In a numeric column a null
 * becomes NaN, as duckdbColumns gives.
 */
declare function columnStore(): ColumnStore;
/**
 * Geometry with a chunk of rows appended to its dense dot marks, compiling
 * only the chunk: for data that streams in. The spec must be the one the
 * geometry was compiled from (its data is ignored) with nothing a chunk could
 * change: fixed x and y domains, a fixed colour domain when colour is mapped,
 * no mapped radius or facets, and dense dot marks without mark-local data. Anything else is refused, to
 * be recompiled. `rowOffset` is how many rows came before the chunk, so each
 * point's row indexes the whole data. A highlight is dropped: restyle the new
 * geometry with highlightPoints.
 */
declare function appendPoints(geometry: PlotGeometry, spec: PlotSpec, chunk: PlotData, options: Readonly<{
  rowOffset: number;
}>): PlotGeometry;
//#endregion
//#region src/plot/compile.d.ts
declare function compilePlot(spec: PlotSpec): PlotGeometry;
//#endregion
//#region src/plot/pushdown.d.ts
/**
 * Pushdown: a spec whose data lives in a SQL engine (DuckDB in Bun, Node or
 * the browser, or Polars' SQL context), drawn from what the engine sends back
 * rather than every row. Binned rect marks are counted in the engine, on
 * breakpoints from the same functions local binning uses, so the chart is the
 * one compiling every row would draw; other marks pull only the columns they
 * use. As VegaFusion does for Vega.
 */
type SqlSource = Readonly<{
  /**
   * What follows FROM: a table name, or a subquery or table function. It is
   * inserted as written, so it must never come from untrusted input. Field
   * names from the spec are quoted.
   */
  from: string; /** Runs a query and returns its result as a column table, such as with fromDuckDB. */
  query: (sql: string) => Promise<ColumnTable>;
}>;
/**
 * The spec with its data drawn from a SQL engine: each binned rect mark's bins
 * counted there, and every other mark's columns pulled. A spec that already
 * has data is returned as it is. Faceted specs are refused: facets need every
 * mark's rows.
 */
declare function pushdown(spec: PlotSpec, source: SqlSource): Promise<PlotSpec>;
//#endregion
//#region src/plot/columns.d.ts
/** A column table from named columns, which must all have the same length. */
declare function columnTable(columns: Readonly<Record<string, Column>>): ColumnTable;
/**
 * Data as row objects. A column table builds them once and keeps them, for the
 * paths that work on rows: facets, transforms, keys and titles, the marks that
 * read whole records, and apps that look a row up.
 */
declare function rowsOf(rows: PlotData): ReadonlyArray<Row>;
/**
 * An Arrow table as flechette and apache-arrow present one, typed structurally
 * so foldkit-viz depends on neither.
 */
interface ArrowTable {
  readonly numRows: number;
  readonly schema: {
    readonly fields: ReadonlyArray<{
      readonly name: string;
    }>;
  };
  getChild(name: string): {
    toArray(): ArrayLike<unknown>;
    readonly nullCount?: number;
    [Symbol.iterator]?(): Iterator<unknown>;
  } | null;
}
type ColumnConversionOptions = Readonly<{
  /** Preserve BigInt values in these fields as decimal strings, including across chunks. */bigIntAsText?: ReadonlyArray<string>;
}>;
/** A column table over an Arrow table's columns, typed arrays kept as they are. */
declare function fromArrow(table: ArrowTable, options?: ColumnConversionOptions): ColumnTable;
/**
 * A DuckDB result read into memory, as @duckdb/node-api's DuckDBResultReader
 * presents one (from runAndReadAll), typed structurally so foldkit-viz does not
 * depend on DuckDB.
 */
interface DuckDBReader {
  columnNames(): ReadonlyArray<string>;
  getColumnsJS(): ReadonlyArray<ReadonlyArray<unknown>>;
}
/**
 * A column table from DuckDB columns already converted to JS values: a whole
 * result's `reader.getColumnsJS()`, or one streamed chunk's
 * `chunk.convertColumns(JSDuckDBValueConverter)`. Numeric, temporal and
 * safe numeric BigInt columns become Float64Arrays. Nulls are NaN and dates are
 * epoch milliseconds in numeric columns. Use `bigIntAsText` for exact BigInts.
 */
declare function duckdbColumns(names: ReadonlyArray<string>, columns: ReadonlyArray<ReadonlyArray<unknown>>, options?: ColumnConversionOptions): ColumnTable;
/** A column table over a DuckDB result read into memory, such as `await connection.runAndReadAll(sql)`. */
declare const fromDuckDB: (reader: DuckDBReader, options?: ColumnConversionOptions) => ColumnTable;
//#endregion
//#region src/plot/channels.d.ts
/** Interpret ISO dates, including unzoned date-times, as portable instants. */
declare function plotTimestamp(value: string): number;
//#endregion
//#region src/plot/format.d.ts
/** Use the same descriptor for chart ticks, data tables and host-owned readouts. */
declare function plotValueFormatter(format: PlotValueFormat, path?: string): (value: Value | undefined) => string;
//#endregion
//#region src/plot/shared-scales.d.ts
declare const positionProperties: readonly ["type", "domain", "zero", "base", "constant", "exponent", "padding", "zone"];
declare const colorProperties: readonly ["type", "domain", "scheme", "range"];
type SharedScale<Scale, Keys extends keyof Scale> = Pick<Scale, Keys> & Required<Pick<Scale, Extract<Keys, 'type' | 'domain'>>>;
type SharedPositionScale = SharedScale<PositionScaleSpec, (typeof positionProperties)[number]>;
type SharedPlotScales = Readonly<{
  x?: SharedPositionScale;
  y?: SharedPositionScale;
  color?: SharedScale<ColorScaleSpec, (typeof colorProperties)[number]>;
}>;
/** Apply explicit scales to independent plots. A conflicting local setting reports its spec path. */
declare const sharePlotScales: (scales: SharedPlotScales) => (spec: PlotSpec) => PlotSpec;
//#endregion
//#region src/plot/polar.d.ts
/** Where an angular label sits, just outside the outer ring, and how it anchors. */
interface AngularLabel {
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'middle' | 'end';
}
declare function angularLabel(geometry: PolarGeometry, angle: number): AngularLabel;
/** A spoke from the inner to the outer ring, at an angle. */
declare function spokeOf(geometry: PolarGeometry, angle: number): readonly [number, number, number, number];
//#endregion
//#region src/plot/interaction.d.ts
/**
 * Pure helpers for interaction with compiled plots. They install no listeners
 * and hold no state: the parent turns pointer events into plot pixels, asks
 * these what lies there, and keeps the answer in its Model.
 */
type ClientPoint = Readonly<{
  x: number;
  y: number;
}>;
/** The rendered element's bounding rectangle, as getBoundingClientRect gives it. */
type ClientRect = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;
/** A pointer's client position as plot pixels, through the element's rendered size. */
declare function pointerToPlot(client: ClientPoint, rect: ClientRect, geometry: Pick<PlotGeometry, 'width' | 'height'>): ClientPoint;
/** The data value at a pixel on an axis, or undefined off a band. */
declare function invertAxis(axis: PlotAxis, pixel: number): number | string | undefined;
type PlotLocation = Readonly<{
  facet: FacetGeometry; /** Data value under the pixel on each axis: a number on continuous axes, a band's name on band axes. */
  x: number | string | undefined;
  y: number | string | undefined;
}>;
/** The facet under a plot pixel, and the data coordinates there; undefined outside every plot area. */
declare function invertPlot(geometry: PlotGeometry, x: number, y: number): PlotLocation | undefined;
type PlotHit = Readonly<{
  facet: string; /** The mark's index in the spec. */
  mark: number; /** The graphic's key; for dense marks, the packed graphic's key. */
  key: string; /** For dense marks, the row of the mark's data under the pointer. */
  row: number | undefined;
  x: number;
  y: number;
  distance: number;
}>;
type PlotIndex = Readonly<{
  /** Points indexed. */size: number; /** The closest mark within `radius` plot pixels (default 24), if any. */
  nearest: (x: number, y: number, radius?: number) => PlotHit | undefined;
}>;
type PlotTarget = Readonly<{
  facet: string;
  mark: number;
  graphic: number;
  key: string;
  title: string;
  cx: number;
  cy: number;
  left: number;
  right: number;
  domain: readonly [number, number]; /** Numeric y value for a point or the upper edge of a rectangle. */
  value: number | undefined;
  includeEnd: boolean;
  isBar: boolean;
}>;
/** Keyboard and pointer targets for ordinary dots and rectangles with numeric x coordinates. */
declare function plotTargets(geometry: PlotGeometry, options: Readonly<{
  mark: number;
  facet?: string;
  inset?: number;
  finalIntervalClosed?: boolean;
}>): ReadonlyArray<PlotTarget>;
declare function indexPlot(geometry: PlotGeometry): PlotIndex;
/**
 * Restyles a dense dot mark for a new highlight without recompiling: the
 * geometry comes back with that mark's dimmed flags recomputed from `data`,
 * the rows it was compiled from. Positions, palette and row indices are
 * shared with the input, so a PlotIndex built from it stays valid, and every
 * other mark is returned as it was. Recompile to restyle any other mark.
 */
declare function highlightPoints(geometry: PlotGeometry, markIndex: number, data: PlotData, highlight: Highlight | undefined): PlotGeometry;
//#endregion
export { ColumnStore as A, duckdbColumns as C, SqlSource as D, rowsOf as E, columnStore as M, pushdown as O, columnTable as S, fromDuckDB as T, plotValueFormatter as _, PlotLocation as a, ColumnConversionOptions as b, indexPlot as c, plotTargets as d, pointerToPlot as f, sharePlotScales as g, SharedPlotScales as h, PlotIndex as i, appendPoints as j, compilePlot as k, invertAxis as l, spokeOf as m, ClientRect as n, PlotTarget as o, angularLabel as p, PlotHit as r, highlightPoints as s, ClientPoint as t, invertPlot as u, plotTimestamp as v, fromArrow as w, DuckDBReader as x, ArrowTable as y };