import { a as ChartFrame, c as PlotBounds } from "../layout-Dxn4ZwCH.mjs";

//#region src/chart/cells.d.ts
/**
 * Cell geometry for heatmaps: a grid of categorical rows and columns, one
 * rectangle per finite value. Calendar heatmaps (week by weekday) and
 * correlation matrices are the same shape. Colour is the caller's: map
 * `value` through `colorScale` or `divergingScale` over `valueDomain`.
 */
type CellAccessors<T> = Readonly<{
  key: (datum: T, index: number) => string;
  row: (datum: T, index: number) => string;
  column: (datum: T, index: number) => string;
  value: (datum: T, index: number) => number;
}>;
type CellConfig = Readonly<{
  frame: ChartFrame; /** Share of each band left empty between cells, in [0, 1). Default 0.05. */
  padding?: number; /** Explicit orders; every row and column in the data must appear. Default first-seen. */
  rowOrder?: ReadonlyArray<string>;
  columnOrder?: ReadonlyArray<string>;
}>;
type Cell<T> = Readonly<{
  datum: T;
  key: string;
  row: string;
  column: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
}>;
type CellBand = Readonly<{
  key: string;
  position: number;
}>;
type CellGeometry<T> = Readonly<{
  cells: ReadonlyArray<Cell<T>>;
  rows: ReadonlyArray<CellBand>;
  columns: ReadonlyArray<CellBand>; /** [min, max] of the finite values; [0, 0] when there are none. */
  valueDomain: readonly [number, number];
  plot: PlotBounds;
}>;
declare function cellGeometry<T>(data: ReadonlyArray<T>, accessors: CellAccessors<T>, config: CellConfig): CellGeometry<T>;
//#endregion
export { Cell, CellAccessors, CellBand, CellConfig, CellGeometry, cellGeometry };