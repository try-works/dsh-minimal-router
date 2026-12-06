//#region src/math/brush.ts
const BRUSH_IDLE = {
	anchor: 0,
	extent: 0,
	active: false
};
const StartedBrush = (x) => ({
	_tag: "StartedBrush",
	x
});
const MovedBrush = (x) => ({
	_tag: "MovedBrush",
	x
});
const EndedBrush = (x) => ({
	_tag: "EndedBrush",
	x
});
const ClearedBrush = () => ({ _tag: "ClearedBrush" });
function brushUpdate(state, msg) {
	switch (msg._tag) {
		case "StartedBrush": return {
			anchor: msg.x,
			extent: msg.x,
			active: true
		};
		case "MovedBrush": return state.active ? {
			...state,
			extent: msg.x
		} : state;
		case "EndedBrush": return {
			anchor: state.anchor,
			extent: msg.x,
			active: false
		};
		case "ClearedBrush": return BRUSH_IDLE;
	}
}
/**
* Returns the selected pixel range as [lo, hi] (always lo ≤ hi).
* Returns null when the brush is idle / has zero width.
*/
function brushExtent(state) {
	const lo = Math.min(state.anchor, state.extent);
	const hi = Math.max(state.anchor, state.extent);
	if (hi - lo < 2) return null;
	return [lo, hi];
}
/**
* Returns true if `x` falls within the brush selection.
* Always false when the brush is idle.
*/
function brushContains(state, x) {
	const ext = brushExtent(state);
	if (!ext) return false;
	return x >= ext[0] && x <= ext[1];
}
/**
* Map brush pixel extent back to domain values using an invert function.
* Provide the `.invert()` of a `linearInvertible` scale.
*/
function brushDomain(state, invert) {
	const ext = brushExtent(state);
	if (!ext) return null;
	return [invert(ext[0]), invert(ext[1])];
}
//#endregion
export { BRUSH_IDLE, ClearedBrush, EndedBrush, MovedBrush, StartedBrush, brushContains, brushDomain, brushExtent, brushUpdate };
