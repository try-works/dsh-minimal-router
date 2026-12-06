import { F as PlotSpec, P as PlotGeometry } from "./types-HEoq4Hki.mjs";

//#region src/plot/describe.d.ts
/**
 * A plain-language summary of a compiled plot: what it draws and how many,
 * what each axis covers, and what colour shows. Meant for an SVG's desc or an
 * aria-describedby target.
 */
declare function describePlot(geometry: PlotGeometry): string;
type PlotTable = Readonly<{
  caption: string;
  headers: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<string>>; /** How many rows the data has; more than `rows.length` when the table is cut short. */
  total: number;
}>;
type TableOptions = Readonly<{
  limit?: number;
}>;
/**
 * The data a spec plots, as a table: the first mark that reads fields, with a
 * column for each field it reads (headed by its axis or colour label when the
 * spec gives one), in a reading order (title first, then
 * positions, then values and colours). At most `limit` rows (default 200);
 * `total` says how many there are.
 */
declare function plotTable(spec: PlotSpec, options?: TableOptions): PlotTable;
/** Accessible tables in layer order, using the geometry compiled from this spec for bins. */
declare function plotTables(spec: PlotSpec, geometry: PlotGeometry, options?: TableOptions): ReadonlyArray<PlotTable>;
//#endregion
export { plotTables as i, describePlot as n, plotTable as r, PlotTable as t };