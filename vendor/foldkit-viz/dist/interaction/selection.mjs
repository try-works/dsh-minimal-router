//#region src/interaction/selection.ts
const SELECTION_NONE = { _tag: "None" };
const intervalSelection = (axis, [first, second]) => {
	const domain = [Math.min(first, second), Math.max(first, second)];
	return domain[0] === domain[1] ? SELECTION_NONE : {
		_tag: "Interval",
		axis,
		domain
	};
};
const keySelection = (keys) => {
	const unique = [...new Set(keys)];
	return unique.length === 0 ? SELECTION_NONE : {
		_tag: "Keys",
		keys: unique
	};
};
const clampSelection = (selection, bounds) => {
	if (selection._tag !== "Interval") return selection;
	const [lower, upper] = [Math.min(...bounds), Math.max(...bounds)];
	if (selection.domain[1] <= lower || selection.domain[0] >= upper) return SELECTION_NONE;
	return intervalSelection(selection.axis, [Math.max(lower, selection.domain[0]), Math.min(upper, selection.domain[1])]);
};
const selectionContainsValue = (selection, axis, value) => selection._tag === "Interval" && selection.axis === axis && value >= selection.domain[0] && value <= selection.domain[1];
const selectionContainsKey = (selection, key) => selection._tag === "Keys" && selection.keys.includes(key);
//#endregion
export { SELECTION_NONE, clampSelection, intervalSelection, keySelection, selectionContainsKey, selectionContainsValue };
