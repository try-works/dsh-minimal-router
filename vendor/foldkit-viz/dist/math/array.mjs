//#region src/math/array.ts
/**
* @module math/array
* @description
* Aggregation, search, and transformation utilities — D3 `d3-array` parity.
* Works with plain `ReadonlyArray<T>` and optional accessor functions.
* @category Array
*/
function asNumber(value) {
	return Number(value);
}
/**
* Returns `[min, max]` in a single pass, or `[undefined, undefined]` for an empty array.
* @category Array
*/
function extent(values, accessor) {
	let lo = Number.POSITIVE_INFINITY;
	let hi = Number.NEGATIVE_INFINITY;
	for (const v of values) {
		const n = accessor ? accessor(v) : asNumber(v);
		if (n < lo) lo = n;
		if (n > hi) hi = n;
	}
	if (!Number.isFinite(lo)) return [void 0, void 0];
	return [lo, hi];
}
function sum(values, accessor) {
	let s = 0;
	for (const v of values) s += accessor ? accessor(v) : asNumber(v);
	return s;
}
function mean(values, accessor) {
	if (values.length === 0) return NaN;
	return sum(values, accessor) / values.length;
}
function median(values, accessor) {
	const ns = [...values].map(accessor ?? asNumber).sort((a, b) => a - b);
	const m = ns.length;
	if (m === 0) return NaN;
	const mid = m >> 1;
	return m & 1 ? ns[mid] : (ns[mid - 1] + ns[mid]) / 2;
}
function variance(values, accessor) {
	if (values.length < 2) return NaN;
	const mu = mean(values, accessor);
	let s = 0;
	for (const v of values) {
		const d = (accessor ? accessor(v) : asNumber(v)) - mu;
		s += d * d;
	}
	return s / (values.length - 1);
}
function deviation(values, accessor) {
	return Math.sqrt(variance(values, accessor));
}
function cumsum(values, accessor) {
	const result = [];
	let acc = 0;
	for (const v of values) {
		acc += accessor ? accessor(v) : asNumber(v);
		result.push(acc);
	}
	return result;
}
function group(values, key) {
	const map = /* @__PURE__ */ new Map();
	for (const v of values) {
		const k = key(v);
		const arr = map.get(k);
		if (arr) arr.push(v);
		else map.set(k, [v]);
	}
	return map;
}
function rollup(values, reduce, key) {
	const grouped = group(values, key);
	const result = /* @__PURE__ */ new Map();
	for (const [k, g] of grouped) result.set(k, reduce(g));
	return result;
}
/**
* Returns the index of the first value in `sorted` greater than `value`.
* Equivalent to D3's `bisectRight` — the default `d3.bisect`.
*/
function bisect(sorted, value) {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = lo + hi >>> 1;
		if (sorted[mid] <= value) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}
/**
* Returns the index of the first value in `sorted` greater than or equal to `value`.
* Equivalent to D3's `bisectLeft`.
*/
function bisectLeft(sorted, value) {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = lo + hi >>> 1;
		if (sorted[mid] < value) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}
function pairs(values) {
	const result = [];
	for (let i = 1; i < values.length; i++) result.push([values[i - 1], values[i]]);
	return result;
}
function zip(a, b) {
	const len = Math.min(a.length, b.length);
	const result = [];
	for (let i = 0; i < len; i++) {
		const first = a[i];
		const second = b[i];
		const firstValue = first;
		const secondValue = second;
		result.push([firstValue, secondValue]);
	}
	return result;
}
/** Generate an array of `count` evenly-spaced values from `start` to `stop` (inclusive). */
function range(start, stop, step = 1) {
	const result = [];
	for (let i = start; step > 0 ? i <= stop : i >= stop; i += step) result.push(i);
	return result;
}
//#endregion
export { bisect, bisectLeft, cumsum, deviation, extent, group, mean, median, pairs, range, rollup, sum, variance, zip };
