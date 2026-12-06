//#region src/chart/segments.ts
/** Contiguous caller-defined runs, without sorting, mutation or gap inference. */
function contiguousRuns(data, accessors) {
	let previousX = -Infinity;
	for (const [index, datum] of data.entries()) {
		const x = accessors.x(datum, index);
		if (!Number.isFinite(x) || x <= previousX) throw new RangeError("Run X values must be finite and strictly increasing");
		previousX = x;
	}
	const runs = [];
	let current = [];
	let previous = null;
	for (const [index, datum] of data.entries()) {
		if (!accessors.defined(datum, index)) {
			current = [];
			previous = null;
			continue;
		}
		if (current.length === 0 || previous !== null && !accessors.connect(previous.datum, datum)) {
			current = [];
			runs.push(current);
		}
		current.push(datum);
		previous = { datum };
	}
	return runs;
}
//#endregion
export { contiguousRuns };
