//#region src/math/stats.d.ts
declare function quantile(sorted: readonly number[], p: number): number;
interface BoxStats {
  readonly min: number;
  readonly q1: number;
  readonly median: number;
  readonly q3: number;
  readonly max: number;
  readonly iqr: number;
  readonly fenceLow: number;
  readonly fenceHigh: number;
  readonly outliers: readonly number[];
}
type DensityPoint = Readonly<{
  value: number;
  density: number;
}>;
declare function silvermanBandwidth(values: ReadonlyArray<number>): number;
declare function kde(data: ReadonlyArray<number>, thresholds: ReadonlyArray<number>, bandwidth: number): ReadonlyArray<DensityPoint>;
declare function boxStats(values: readonly number[]): BoxStats;
/** The standard normal quantile: the z with P(Z <= z) = p. */
declare function normalQuantile(p: number): number;
/** Student's t quantile: the t with P(T <= t) = p for `df` degrees of freedom. */
declare function studentTQuantile(p: number, df: number): number;
type EcdfStep = Readonly<{
  x: number;
  p: number;
}>;
/** Empirical CDF: one step per distinct finite value, p the share of values at or below it. */
declare function ecdf(values: ReadonlyArray<number>): ReadonlyArray<EcdfStep>;
type QuantilePair = Readonly<{
  theoretical: number;
  sample: number;
}>;
/** Normal QQ pairs: sorted finite samples against normal quantiles at (i - 0.5) / n. */
declare function qqNormal(values: ReadonlyArray<number>): ReadonlyArray<QuantilePair>;
type WindowReducer = 'mean' | 'median' | 'sum' | 'min' | 'max';
type MovingWindowOptions = Readonly<{
  size: number;
  reduce: WindowReducer; /** Trailing windows end at each value; centred windows surround it. Default trailing. */
  anchor?: 'trailing' | 'centre'; /** Shrink windows at the edges instead of leaving them undefined. Default false. */
  partial?: boolean;
}>;
/**
 * Reduces a sliding window at each position. Incomplete windows, and windows
 * holding a non-finite value, are NaN, which charts omit and lines break at.
 */
declare function movingWindow(values: ReadonlyArray<number>, options: MovingWindowOptions): ReadonlyArray<number>;
//#endregion
export { BoxStats, DensityPoint, EcdfStep, MovingWindowOptions, QuantilePair, WindowReducer, boxStats, ecdf, kde, movingWindow, normalQuantile, qqNormal, quantile, silvermanBandwidth, studentTQuantile };