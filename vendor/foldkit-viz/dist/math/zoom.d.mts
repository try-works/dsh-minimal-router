//#region src/math/zoom.d.ts
type TransformMatrix = Readonly<{
  scaleX: number;
  scaleY: number;
  translateX: number;
  translateY: number;
  skewX: number;
  skewY: number;
}>;
type Point = Readonly<{
  x: number;
  y: number;
}>;
declare function identityMatrix(): TransformMatrix;
declare function createMatrix(partial: Partial<TransformMatrix>): TransformMatrix;
declare function inverseMatrix(m: TransformMatrix): TransformMatrix;
declare function applyMatrixToPoint(m: TransformMatrix, {
  x,
  y
}: Point): Point;
declare function applyInverseMatrixToPoint(m: TransformMatrix, p: Point): Point;
declare function scaleMatrix(scaleX: number, scaleY?: number): TransformMatrix;
declare function translateMatrix(translateX: number, translateY: number): TransformMatrix;
declare function multiplyMatrices(a: TransformMatrix, b: TransformMatrix): TransformMatrix;
declare function composeMatrices(...matrices: TransformMatrix[]): TransformMatrix;
/** Scale around an arbitrary point (the key zoom-at-cursor operation). */
declare function scaleAt(m: TransformMatrix, sx: number, sy: number, point: Point): TransformMatrix;
/** Apply a relative translation to an existing transform. */
declare function translateBy(m: TransformMatrix, tx: number, ty: number): TransformMatrix;
/** Replace the translation component, keeping scale/skew. */
declare function setTranslate(m: TransformMatrix, tx: number, ty: number): TransformMatrix;
/**
 * Clamp scale. Returns `prev` unchanged if the new matrix violates scale bounds —
 * matching visx's constrain semantics so the matrix stays valid.
 */
declare function constrainScale(m: TransformMatrix, prev: TransformMatrix, minScale: number, maxScale: number): TransformMatrix;
/** Returns the CSS / SVG `matrix(a,b,c,d,e,f)` string for a transform attribute. */
declare function matrixToString(m: TransformMatrix): string;
declare function matrixToInverseString(m: TransformMatrix): string;
/**
 * Given a linear scale mapping [domain] → [range], returns the new domain
 * that describes the visible portion of the data after applying `m`.
 *
 * Use this to re-render axes in a zoomed chart without applying an SVG
 * transform — the chart re-derives which data is visible and at what positions.
 */
declare function rescaleDomain(domain: readonly [number, number], range: readonly [number, number], m: TransformMatrix, axis: 'x' | 'y'): readonly [number, number];
//#endregion
export { Point, TransformMatrix, applyInverseMatrixToPoint, applyMatrixToPoint, composeMatrices, constrainScale, createMatrix, identityMatrix, inverseMatrix, matrixToInverseString, matrixToString, multiplyMatrices, rescaleDomain, scaleAt, scaleMatrix, setTranslate, translateBy, translateMatrix };