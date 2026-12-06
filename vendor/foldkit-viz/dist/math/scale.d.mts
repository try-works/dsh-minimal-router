//#region src/math/scale.d.ts
type LinearScaleConfig = Readonly<{
  domain: readonly [number, number];
  range: readonly [number, number];
  clamp?: boolean;
}>;
declare function linear(config: LinearScaleConfig): (value: number) => number;
declare function linearTicks(domain: readonly [number, number], count?: number): ReadonlyArray<number>;
type SqrtScaleConfig = Readonly<{
  domain: readonly [number, number];
  range: readonly [number, number];
  clamp?: boolean;
}>;
declare function sqrt(config: SqrtScaleConfig): (value: number) => number;
/**
 * Maps a discrete domain to a discrete range, cycling through range values
 * if the domain is larger than the range — D3 scaleOrdinal parity.
 */
declare function ordinal<R>(domain: ReadonlyArray<string>, range: ReadonlyArray<R>): (value: string) => R;
type PointScale = Readonly<{
  position: (value: string) => number;
  step: number;
  domain: ReadonlyArray<string>;
}>;
declare function point(config: {
  domain: ReadonlyArray<string>;
  range: readonly [number, number];
  padding?: number;
}): PointScale;
type BandScaleConfig = Readonly<{
  domain: ReadonlyArray<string>;
  range: readonly [number, number];
  paddingInner?: number;
  paddingOuter?: number;
}>;
type BandScale = Readonly<{
  position: (value: string) => number;
  bandwidth: number;
  step: number;
  domain: ReadonlyArray<string>;
}>;
declare function band(config: BandScaleConfig): BandScale;
type LogScaleConfig = Readonly<{
  domain: readonly [number, number];
  range: readonly [number, number];
  base?: number;
  clamp?: boolean;
}>;
declare function log(config: LogScaleConfig): (value: number) => number;
/** Ticks at each power of base within [domain[0], domain[1]]. */
declare function logTicks(domain: readonly [number, number], base?: number): ReadonlyArray<number>;
declare function threshold<T>(domain: ReadonlyArray<number>, range: ReadonlyArray<T>): (value: number) => T | undefined;
type InvertibleScale = ((value: number) => number) & {
  readonly invert: (rangeValue: number) => number;
};
/** Linear scale with `.invert()` for reverse lookup (range → domain). */
declare function linearInvertible(config: LinearScaleConfig): InvertibleScale;
/** Expand a [min, max] domain to nice round tick boundaries. */
declare function niceLinear(domain: readonly [number, number], count?: number): readonly [number, number];
/**
 * Maps sorted input data to a discrete range by quantile thresholds.
 * D3 scaleQuantile parity.
 */
declare function scaleQuantile<T>(data: ReadonlyArray<number>, range: ReadonlyArray<T>): (value: number) => T | undefined;
/**
 * Maps a continuous domain to a discrete range by equal-width steps.
 * D3 scaleQuantize parity.
 */
declare function scaleQuantize<T>(domain: readonly [number, number], range: ReadonlyArray<T>): (value: number) => T | undefined;
/**
 * Maps a continuous domain to a continuous interpolator (e.g. color).
 * D3 scaleSequential parity.
 */
declare function scaleSequential(domain: readonly [number, number], interpolator: (t: number) => string): (value: number) => string;
/**
 * Generalised power scale. exp=1 → linear, exp=0.5 → sqrt.
 * D3 scalePow parity.
 */
declare function scalePow(config: {
  domain: readonly [number, number];
  range: readonly [number, number];
  exponent?: number;
  clamp?: boolean;
}): (value: number) => number;
/**
 * Symmetric log scale — handles zero and negative values.
 * D3 scaleSymlog parity.
 */
declare function scaleSymlog(config: {
  domain: readonly [number, number];
  range: readonly [number, number];
  constant?: number;
  clamp?: boolean;
}): (value: number) => number;
/** 1:1 passthrough — value and range are the same space (pixel coords). */
declare function scaleIdentity(): (value: number) => number;
//#endregion
export { BandScale, BandScaleConfig, InvertibleScale, LinearScaleConfig, LogScaleConfig, PointScale, SqrtScaleConfig, band, linear, linearInvertible, linearTicks, log, logTicks, niceLinear, ordinal, point, scaleIdentity, scalePow, scaleQuantile, scaleQuantize, scaleSequential, scaleSymlog, sqrt, threshold };