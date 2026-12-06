//#region src/math/downsample.d.ts
/**
 * Downsampling for long series, so a chart draws thousands of points instead
 * of millions without losing the shape a reader would see.
 *
 * Both functions take data in increasing x order, drop non-finite points and
 * return original rows in their original order, so keys and tooltips survive.
 */
type DownsampleAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  y: (datum: T, index: number) => number;
}>;
/**
 * Largest-Triangle-Three-Buckets (Steinarsson, 2013): keeps the first and last
 * points, and from each bucket between them the point forming the largest
 * triangle with the previous pick and the next bucket's average. Returns
 * `threshold` points, or the data unchanged when it has no more than that.
 */
declare function lttb<T>(data: ReadonlyArray<T>, accessors: DownsampleAccessors<T>, threshold: number): ReadonlyArray<T>;
/**
 * M4 aggregation (Jugel et al., 2014): split x into `width` equal columns,
 * one per pixel, and keep each column's first, last, lowest and highest
 * point. A line drawn through the result is pixel-identical to the full line
 * at that width.
 */
declare function m4<T>(data: ReadonlyArray<T>, accessors: DownsampleAccessors<T>, options: Readonly<{
  width: number;
}>): ReadonlyArray<T>;
//#endregion
export { DownsampleAccessors, lttb, m4 };