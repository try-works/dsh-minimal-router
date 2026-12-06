//#region src/math/bin2d.d.ts
/**
 * Two-dimensional binning for density views of large scatters.
 *
 * `rectBins` counts data into a grid in data units, for 2D histograms drawn
 * through a Cartesian layout. `hexbin` groups already-projected points into
 * hexagons in pixel space, after d3-hexbin
 * (https://github.com/d3/d3-hexbin/blob/main/src/hexbin.js). Non-finite
 * values are skipped.
 */
type Bin2dAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  y: (datum: T, index: number) => number;
}>;
type RectBinsConfig = Readonly<{
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  xCount: number;
  yCount: number;
}>;
type RectBin<T> = Readonly<{
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  count: number;
  values: ReadonlyArray<T>;
}>;
/**
 * Counts data into an xCount by yCount grid over the domains. Cells are
 * half-open, [x0, x1), except the last on each axis, which also takes the
 * domain maximum. Values outside the domains are left out. Every cell is
 * returned, column by column, so an empty cell can still be drawn.
 */
declare function rectBins<T>(data: ReadonlyArray<T>, accessors: Bin2dAccessors<T>, config: RectBinsConfig): ReadonlyArray<RectBin<T>>;
/**
 * The column (or row) of a grid of `n` equal bins over [lo, hi] holding a
 * value, the top bin closed: as rectBins places points, for another engine
 * (a SQL query, say) to place them the same way.
 */
declare const rectBinIndex: (value: number, lo: number, hi: number, n: number) => number;
/** The edges of cell (i, j) in rectBins' grid. */
declare function rectBinEdges(config: RectBinsConfig): (i: number, j: number) => Readonly<{
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}>;
type HexBin<T> = Readonly<{
  /** Centre of the hexagon. */x: number;
  y: number;
  count: number;
  values: ReadonlyArray<T>;
}>;
/** Groups points into pointy-topped hexagons of the given radius, in first-seen order. */
declare function hexbin<T>(points: ReadonlyArray<T>, accessors: Bin2dAccessors<T>, options: Readonly<{
  radius: number;
}>): ReadonlyArray<HexBin<T>>;
/** A closed hexagon path relative to its centre: translate it to each bin. */
declare function hexagonPath(radius: number): string;
//#endregion
export { Bin2dAccessors, HexBin, RectBin, RectBinsConfig, hexagonPath, hexbin, rectBinEdges, rectBinIndex, rectBins };