//#region src/math/tween.ts
/** Linear — no easing */
const easeLinear = (t) => t;
/** Ease out cubic — decelerates toward the end */
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
/** Ease in cubic — accelerates from the start */
const easeInCubic = (t) => t * t * t;
/** Ease in-out cubic — smooth start and end */
const easeInOutCubic = (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
/** Ease out elastic — overshoots slightly then settles */
const easeOutElastic = (t) => {
	if (t === 0 || t === 1) return t;
	const c4 = 2 * Math.PI / 3;
	return 2 ** (-10 * t) * Math.sin((t * 10 - .75) * c4) + 1;
};
/** Ease out back — overshoots and pulls back */
const easeOutBack = (t) => {
	const c1 = 1.70158;
	return 1 + (c1 + 1) * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
/** Create a new tween at rest (progress = 0, elapsed = 0). */
function tweenCreate(duration, ease = easeOutCubic) {
	return {
		progress: 0,
		duration,
		elapsed: 0,
		ease
	};
}
/**
* Advance a tween by `dt` milliseconds.
* Returns a new Tween — never mutates.
*/
function tweenStep(tween, dt) {
	const elapsed = Math.min(tween.elapsed + dt, tween.duration);
	const raw = tween.duration > 0 ? elapsed / tween.duration : 1;
	return {
		...tween,
		elapsed,
		progress: tween.ease(Math.min(1, raw))
	};
}
/** True when the tween has completed (elapsed ≥ duration). */
function tweenDone(tween) {
	return tween.elapsed >= tween.duration;
}
/** Interpolate between two numbers using the tween's current progress. */
function tweenValue(from, to, tween) {
	return from + (to - from) * tween.progress;
}
/**
* Interpolate between two SVG path `d=` strings character-by-character.
* Numeric tokens are interpolated; non-numeric chars are taken from `to`.
* Both paths must have the same command structure.
*/
function tweenPath(from, to, tween) {
	if (tween.progress >= 1) return to;
	if (tween.progress <= 0) return from;
	const NUM = /-?[0-9]*\.?[0-9]+/g;
	const fromNums = [...from.matchAll(NUM)].map((m) => parseFloat(m[0]));
	const toNums = [...to.matchAll(NUM)].map((m) => parseFloat(m[0]));
	const n = Math.min(fromNums.length, toNums.length);
	let result = to;
	let idx = n - 1;
	result = result.replace(NUM, (match) => {
		if (idx < 0) return match;
		const f = fromNums[idx] ?? parseFloat(match);
		const t2 = toNums[idx] ?? parseFloat(match);
		idx--;
		const v = f + (t2 - f) * tween.progress;
		return String(Math.round(v * 1e3) / 1e3);
	});
	return result;
}
/** True if every tween in the array is complete. */
function allTweensDone(tweens) {
	return tweens.every(tweenDone);
}
//#endregion
export { allTweensDone, easeInCubic, easeInOutCubic, easeLinear, easeOutBack, easeOutCubic, easeOutElastic, tweenCreate, tweenDone, tweenPath, tweenStep, tweenValue };
