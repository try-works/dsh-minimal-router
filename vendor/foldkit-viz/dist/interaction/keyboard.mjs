//#region src/interaction/keyboard.ts
/**
* The command a key gives a chart: arrows step by one, Page Up and Page Down
* by a page, Home and End jump to the ends, Escape clears, and Enter or Space
* selects. Undefined for any other key, or when Ctrl, Alt or Meta is held.
*/
function chartCommandOf(key, modifiers = {}, options = {}) {
	if (modifiers.ctrlKey === true || modifiers.altKey === true || modifiers.metaKey === true) return void 0;
	const page = Math.max(1, Math.floor(options.page ?? 10));
	switch (key) {
		case "ArrowRight":
		case "ArrowDown": return {
			_tag: "Step",
			by: 1
		};
		case "ArrowLeft":
		case "ArrowUp": return {
			_tag: "Step",
			by: -1
		};
		case "PageDown": return {
			_tag: "Step",
			by: page
		};
		case "PageUp": return {
			_tag: "Step",
			by: -page
		};
		case "Home": return {
			_tag: "Jump",
			to: "first"
		};
		case "End": return {
			_tag: "Jump",
			to: "last"
		};
		case "Escape": return { _tag: "Clear" };
		case "Enter":
		case " ": return { _tag: "Select" };
		default: return;
	}
}
/**
* The target a command leads to among `count` targets, from `current` (none
* when nothing is active). Stepping from none starts at the first target going
* forward and the last going back. A single step wraps unless `wrap` is false;
* a page step stops at the ends. Clear gives none, and Select keeps the current
* target.
*/
function targetAfter(count, current, command, options = {}) {
	if (count <= 0) return void 0;
	const last = count - 1;
	switch (command._tag) {
		case "Clear": return;
		case "Select": return current;
		case "Jump": return command.to === "first" ? 0 : last;
		case "Step": {
			if (current === void 0) return command.by > 0 ? 0 : last;
			const next = current + command.by;
			if (next >= 0 && next <= last) return next;
			if ((options.wrap ?? true) && Math.abs(command.by) === 1) return next < 0 ? last : 0;
			return Math.min(last, Math.max(0, next));
		}
	}
}
//#endregion
export { chartCommandOf, targetAfter };
