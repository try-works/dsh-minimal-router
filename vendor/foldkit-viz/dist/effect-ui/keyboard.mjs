import { t as chartKey } from "../keyboard-event-rjS7jCbm.mjs";
import { chartCommandOf, targetAfter } from "../interaction/keyboard.mjs";
//#region src/effect-ui/keyboard.ts
const commandFrom = (keyEvent, options) => {
	const key = chartKey(keyEvent);
	return key === void 0 ? void 0 : chartCommandOf(key, {}, options);
};
/** An Effect UI keydown handler. Use `preventDefault: true` to consume only handled keys. */
const chartKeyDown = (toMessage, options = {}) => (keyEvent) => {
	const command = commandFrom(keyEvent, options);
	return command === void 0 ? void 0 : toMessage(command);
};
/** Computes a roving-focus target and message for an application's scoped focus command. */
const chartKeyDownFocus = (config) => (keyEvent) => {
	const command = commandFrom(keyEvent, config);
	if (command === void 0) return void 0;
	const target = targetAfter(config.count, config.current, command, config);
	if (target === void 0) return void 0;
	return {
		focusSelector: config.focusSelector(target),
		message: config.toMessage(target, command)
	};
};
//#endregion
export { chartKeyDown, chartKeyDownFocus };
