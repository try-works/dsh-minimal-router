import { applyMatrixToPoint, inverseMatrix } from "../math/zoom.mjs";
//#region src/interaction/coordinates.ts
/** Convert client coordinates using the actual SVG-local → client affine matrix. */
function clientToLocal(point, matrix) {
	if (![
		point.x,
		point.y,
		matrix.a,
		matrix.b,
		matrix.c,
		matrix.d,
		matrix.e,
		matrix.f
	].every(Number.isFinite)) throw new RangeError("Coordinates and matrix fields must be finite");
	const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
	if (determinant === 0 || !Number.isFinite(determinant)) return null;
	const inverse = inverseMatrix({
		scaleX: matrix.a,
		scaleY: matrix.d,
		skewX: matrix.c,
		skewY: matrix.b,
		translateX: 0,
		translateY: 0
	});
	if (!Object.values(inverse).every(Number.isFinite)) return null;
	const result = applyMatrixToPoint(inverse, {
		x: point.x - matrix.e,
		y: point.y - matrix.f
	});
	return Number.isFinite(result.x) && Number.isFinite(result.y) ? result : null;
}
//#endregion
export { clientToLocal };
