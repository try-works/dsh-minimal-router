//#region src/interaction/inspection.ts
/** Return an original observation; equal distances choose the lexicographically smaller key. */
function nearestByX(data, accessors, x) {
	if (!Number.isFinite(x)) throw new RangeError("Inspection coordinate must be finite");
	const seen = /* @__PURE__ */ new Set();
	let best = null;
	for (const [index, datum] of data.entries()) {
		const key = accessors.key(datum, index);
		const value = accessors.x(datum, index);
		if (key.length === 0 || seen.has(key) || !Number.isFinite(value)) throw new RangeError("Observations require unique non-empty keys and finite coordinates");
		seen.add(key);
		if (best === null) {
			best = {
				datum,
				key,
				x: value
			};
			continue;
		}
		let distance = Math.abs(value - x), bestDistance = Math.abs(best.x - x);
		if (!Number.isFinite(distance) || !Number.isFinite(bestDistance)) {
			distance = Math.abs(value / 2 - x / 2);
			bestDistance = Math.abs(best.x / 2 - x / 2);
		}
		if (distance < bestDistance || distance === bestDistance && key < best.key) best = {
			datum,
			key,
			x: value
		};
	}
	return best === null ? null : best.datum;
}
//#endregion
export { nearestByX };
