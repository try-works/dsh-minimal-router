//#region src/math/bin.d.ts
type Bin<T = number> = Readonly<{
  values: ReadonlyArray<T>;
  x0: number;
  x1: number;
  count: number;
}>;
type BinConfig<T = number> = Readonly<{
  /** Extract a numeric value from each datum. Defaults to identity. */value?: (datum: T, index: number) => number; /** Explicit [min, max] domain. Defaults to the extent of the values. */
  domain?: readonly [number, number];
  /**
   * Threshold breakpoints between bins.
   * - A number `n` → approximately `n` uniformly-spaced thresholds (via linearTicks).
   * - An explicit array → use those values as breakpoints.
   * Defaults to 10 auto thresholds.
   */
  thresholds?: number | ReadonlyArray<number>;
}>;
/**
 * Bins an array of data into consecutive non-overlapping intervals.
 * Each bin contains the values that fall within its [x0, x1] range.
 * The first bin's lower bound and last bin's upper bound are inclusive;
 * interior boundaries are exclusive on the left, matching D3 parity.
 */
/**
 * The breakpoints `bin` uses inside a domain, excluding its ends: about `n`
 * nice ticks for a count (default 10), or the given breaks that fall inside.
 * A value's bin is how many breakpoints are at or below it, so another engine
 * (a SQL query, say) can bin exactly as `bin` does.
 */
declare function binThresholds(domain: readonly [number, number], thresholds?: number | ReadonlyArray<number>): ReadonlyArray<number>;
declare function bin<T = number>(data: ReadonlyArray<T>, config?: BinConfig<T>): ReadonlyArray<Bin<T>>;
//#endregion
export { Bin, BinConfig, bin, binThresholds };