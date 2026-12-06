import { i as finiteCoordinate } from "../layout-C-Vjspnw.mjs";
import { area } from "../shape/area.mjs";
//#region src/chart/intervalBand.ts
/** Project one ordered interval run. Bounds are supplied; no statistics are inferred. */
function intervalBandGeometry(data, accessors, layout) {
	const keys = /* @__PURE__ */ new Set();
	let previousX = -Infinity;
	const points = data.map((datum, index) => {
		const x = accessors.x(datum, index), lower = accessors.lower(datum, index), upper = accessors.upper(datum, index), key = accessors.datumKey(datum, index);
		if (![
			x,
			lower,
			upper
		].every(Number.isFinite) || x <= previousX || lower > upper || key.length === 0 || keys.has(key)) throw new RangeError("Band requires ordered finite X, valid bounds and unique non-empty keys");
		previousX = x;
		keys.add(key);
		return {
			datum,
			key,
			x: finiteCoordinate(layout.x(x)),
			lowerY: finiteCoordinate(layout.y(lower)),
			upperY: finiteCoordinate(layout.y(upper))
		};
	});
	const path = points.length < 2 ? null : area(points.map((p) => [p.x, p.upperY]), points.map((p) => [p.x, p.lowerY]), { curve: "linear" });
	if (path !== null && /Infinity|NaN/.test(path)) throw new RangeError("Band path cannot serialise projected coordinates finitely");
	return {
		points,
		path
	};
}
//#endregion
export { intervalBandGeometry };
