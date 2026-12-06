//#region src/shape/areaRadial.d.ts
interface AreaRadialPoint {
  /** Angle in radians (0 = top, clockwise) */
  readonly angle: number;
  /** Outer radius */
  readonly outerRadius: number;
  /** Inner radius (default 0 — fills to centre) */
  readonly innerRadius?: number;
}
interface AreaRadialConfig {
  readonly digits?: number;
}
/**
 * Render a radial area (polar area / wind-rose segment).
 *
 * Points are traced outer-radius first (clockwise), then inner-radius in
 * reverse (to close the shape correctly).
 */
declare function areaRadial(points: ReadonlyArray<AreaRadialPoint>, config?: AreaRadialConfig): string | null;
/**
 * Render a single pie/donut wedge segment from `startAngle` to `endAngle`.
 * More efficient than `areaRadial` when building segmented polar charts.
 */
declare function wedge(startAngle: number, endAngle: number, outerRadius: number, innerRadius?: number, steps?: number, digits?: number): string | null;
//#endregion
export { AreaRadialConfig, AreaRadialPoint, areaRadial, wedge };