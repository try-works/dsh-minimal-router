//#region src/math/contour.d.ts
type Point2D = readonly [number, number];
type Segment2D = readonly [Point2D, Point2D];
type Density2dConfig = Readonly<{
  nx: number;
  ny: number;
  x: readonly [number, number];
  y: readonly [number, number];
  bandwidth?: number;
}>;
declare function density2d(points: ReadonlyArray<readonly [number, number]>, config: Density2dConfig): Float64Array;
declare function contourLines(values: Float64Array | ReadonlyArray<number>, nx: number, ny: number, thresh: number): ReadonlyArray<Segment2D>;
declare function segmentsToPath(segments: ReadonlyArray<Segment2D>, xScale: (x: number) => number, yScale: (y: number) => number): string;
//#endregion
export { Density2dConfig, Point2D, Segment2D, contourLines, density2d, segmentsToPath };