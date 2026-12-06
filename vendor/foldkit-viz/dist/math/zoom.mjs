//#region src/math/zoom.ts
function identityMatrix() {
	return {
		scaleX: 1,
		scaleY: 1,
		translateX: 0,
		translateY: 0,
		skewX: 0,
		skewY: 0
	};
}
function createMatrix(partial) {
	return {
		scaleX: 1,
		scaleY: 1,
		translateX: 0,
		translateY: 0,
		skewX: 0,
		skewY: 0,
		...partial
	};
}
function inverseMatrix(m) {
	const det = m.scaleX * m.scaleY - m.skewY * m.skewX;
	return {
		scaleX: m.scaleY / det,
		scaleY: m.scaleX / det,
		translateX: (m.scaleY * m.translateX - m.skewX * m.translateY) / -det,
		translateY: (m.skewY * m.translateX - m.scaleX * m.translateY) / det,
		skewX: m.skewX / -det,
		skewY: m.skewY / -det
	};
}
function applyMatrixToPoint(m, { x, y }) {
	return {
		x: m.scaleX * x + m.skewX * y + m.translateX,
		y: m.skewY * x + m.scaleY * y + m.translateY
	};
}
function applyInverseMatrixToPoint(m, p) {
	return applyMatrixToPoint(inverseMatrix(m), p);
}
function scaleMatrix(scaleX, scaleY) {
	return createMatrix({
		scaleX,
		scaleY: scaleY ?? scaleX
	});
}
function translateMatrix(translateX, translateY) {
	return createMatrix({
		translateX,
		translateY
	});
}
function multiplyMatrices(a, b) {
	return {
		scaleX: a.scaleX * b.scaleX + a.skewX * b.skewY,
		scaleY: a.skewY * b.skewX + a.scaleY * b.scaleY,
		translateX: a.scaleX * b.translateX + a.skewX * b.translateY + a.translateX,
		translateY: a.skewY * b.translateX + a.scaleY * b.translateY + a.translateY,
		skewX: a.scaleX * b.skewX + a.skewX * b.scaleY,
		skewY: a.skewY * b.scaleX + a.scaleY * b.skewY
	};
}
function composeMatrices(...matrices) {
	if (matrices.length === 0) throw new Error("composeMatrices requires at least one argument");
	if (matrices.length === 1) return matrices[0];
	const [first, second, ...rest] = matrices;
	const product = multiplyMatrices(first, second);
	return rest.length === 0 ? product : composeMatrices(product, ...rest);
}
/** Scale around an arbitrary point (the key zoom-at-cursor operation). */
function scaleAt(m, sx, sy, point) {
	const local = applyInverseMatrixToPoint(m, point);
	return composeMatrices(m, translateMatrix(local.x, local.y), scaleMatrix(sx, sy), translateMatrix(-local.x, -local.y));
}
/** Apply a relative translation to an existing transform. */
function translateBy(m, tx, ty) {
	return composeMatrices(m, translateMatrix(tx, ty));
}
/** Replace the translation component, keeping scale/skew. */
function setTranslate(m, tx, ty) {
	return {
		...m,
		translateX: tx,
		translateY: ty
	};
}
/**
* Clamp scale. Returns `prev` unchanged if the new matrix violates scale bounds —
* matching visx's constrain semantics so the matrix stays valid.
*/
function constrainScale(m, prev, minScale, maxScale) {
	if (m.scaleX < minScale || m.scaleX > maxScale || m.scaleY < minScale || m.scaleY > maxScale) return prev;
	return m;
}
/** Returns the CSS / SVG `matrix(a,b,c,d,e,f)` string for a transform attribute. */
function matrixToString(m) {
	return `matrix(${m.scaleX},${m.skewY},${m.skewX},${m.scaleY},${m.translateX},${m.translateY})`;
}
function matrixToInverseString(m) {
	return matrixToString(inverseMatrix(m));
}
/**
* Given a linear scale mapping [domain] → [range], returns the new domain
* that describes the visible portion of the data after applying `m`.
*
* Use this to re-render axes in a zoomed chart without applying an SVG
* transform — the chart re-derives which data is visible and at what positions.
*/
function rescaleDomain(domain, range, m, axis) {
	const inv = inverseMatrix(m);
	const [r0, r1] = range;
	const [d0, d1] = domain;
	const rangeSpan = r1 - r0;
	if (rangeSpan === 0) return domain;
	const origR0 = axis === "x" ? applyMatrixToPoint(inv, {
		x: r0,
		y: 0
	}).x : applyMatrixToPoint(inv, {
		x: 0,
		y: r0
	}).y;
	const origR1 = axis === "x" ? applyMatrixToPoint(inv, {
		x: r1,
		y: 0
	}).x : applyMatrixToPoint(inv, {
		x: 0,
		y: r1
	}).y;
	const k = (d1 - d0) / rangeSpan;
	return [d0 + (origR0 - r0) * k, d0 + (origR1 - r0) * k];
}
//#endregion
export { applyInverseMatrixToPoint, applyMatrixToPoint, composeMatrices, constrainScale, createMatrix, identityMatrix, inverseMatrix, matrixToInverseString, matrixToString, multiplyMatrices, rescaleDomain, scaleAt, scaleMatrix, setTranslate, translateBy, translateMatrix };
