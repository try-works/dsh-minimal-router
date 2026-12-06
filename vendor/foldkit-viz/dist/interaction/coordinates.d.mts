//#region src/interaction/coordinates.d.ts
type ChartPoint = Readonly<{
  x: number;
  y: number;
}>;
type AffineMatrix = Readonly<{
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}>;
/** Convert client coordinates using the actual SVG-local → client affine matrix. */
declare function clientToLocal(point: ChartPoint, matrix: AffineMatrix): ChartPoint | null;
//#endregion
export { AffineMatrix, ChartPoint, clientToLocal };