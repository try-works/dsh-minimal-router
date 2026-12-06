import { linearTicks } from "./scale.mjs";
//#region src/math/bin.ts
function asNumber(value) {
	return Number(value);
}
const isThresholdArray = (value) => Array.isArray(value);
function valuesExtent(values) {
	let min = Infinity;
	let max = -Infinity;
	for (const v of values) {
		if (v < min) min = v;
		if (v > max) max = v;
	}
	return [min, max];
}
/**
* Bins an array of data into consecutive non-overlapping intervals.
* Each bin contains the values that fall within its [x0, x1] range.
* The first bin's lower bound and last bin's upper bound are inclusive;
* interior boundaries are exclusive on the left, matching D3 parity.
*/
/**
* The breakpoints `bin` uses inside a domain, excluding its ends: about `n`
* nice ticks for a count (default 10), or the given breaks that fall inside.
* A value's bin is how many breakpoints are at or below it, so another engine
* (a SQL query, say) can bin exactly as `bin` does.
*/
function binThresholds(domain, thresholds = 10) {
	const [lo, hi] = domain;
	return (isThresholdArray(thresholds) ? thresholds : linearTicks([lo, hi], thresholds)).filter((t) => t > lo && t < hi);
}
function bin(data, config = {}) {
	const accessor = config.value ?? asNumber;
	const values = data.map((d, i) => accessor(d, i));
	const [domainMin, domainMax] = config.domain ?? valuesExtent(values);
	if (!Number.isFinite(domainMin) || !Number.isFinite(domainMax)) return [];
	const thresholds = binThresholds([domainMin, domainMax], config.thresholds);
	const n = thresholds.length;
	const buckets = Array.from({ length: n + 1 }, () => []);
	for (let i = 0; i < data.length; i++) {
		const v = values[i];
		if (v === void 0 || !Number.isFinite(v)) continue;
		if (v < domainMin || v > domainMax) continue;
		let lo = 0;
		let hi = n;
		while (lo < hi) {
			const mid = lo + hi >> 1;
			const threshold = thresholds[mid];
			if (threshold !== void 0 && v >= threshold) lo = mid + 1;
			else hi = mid;
		}
		buckets[lo].push(data[i]);
	}
	return buckets.map((bucket, i) => {
		return {
			values: bucket,
			x0: i === 0 ? domainMin : thresholds[i - 1],
			x1: i === n ? domainMax : thresholds[i],
			count: bucket.length
		};
	});
}
//#endregion
export { bin, binThresholds };
