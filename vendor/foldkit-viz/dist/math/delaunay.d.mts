//#region src/math/delaunay.d.ts
type Point2D = readonly [number, number];
type Bounds = readonly [number, number, number, number];
type DelaunayResult = Readonly<{
  coords: Float64Array;
  triangles: Uint32Array;
  halfedges: Int32Array;
  hull: Uint32Array;
  inedges: Int32Array;
}>;
declare function triangulate(points: ReadonlyArray<Point2D>): DelaunayResult;
declare function voronoiCells(result: DelaunayResult, bounds: Bounds): ReadonlyArray<ReadonlyArray<Point2D> | null>;
declare function voronoiPath(result: DelaunayResult, bounds: Bounds): string;
declare function voronoiDiagram(points: ReadonlyArray<Point2D>, bounds: Bounds): ReadonlyArray<ReadonlyArray<Point2D> | null>;
//#endregion
export { Bounds, DelaunayResult, Point2D, triangulate, voronoiCells, voronoiDiagram, voronoiPath };