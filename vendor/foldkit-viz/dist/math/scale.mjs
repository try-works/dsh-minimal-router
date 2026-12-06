//#region src/math/scale.ts
function linear(config) {
	const [d0, d1] = config.domain;
	const [r0, r1] = config.range;
	const clamp = config.clamp ?? false;
	if (d0 === d1) return () => r0 * .5 + r1 * .5;
	const k = (r1 - r0) / (d1 - d0);
	return (value) => {
		let t = Number.isFinite(k) ? (value - d0) * k + r0 : (value - d0) / (d1 - d0) * (r1 - r0) + r0;
		if (clamp) t = r1 > r0 ? Math.max(r0, Math.min(r1, t)) : Math.max(r1, Math.min(r0, t));
		return t;
	};
}
function tickStep(start, stop, count) {
	const step0 = Math.abs(stop - start) / Math.max(0, count);
	let step1 = 10 ** Math.floor(Math.log(step0) / Math.LN10);
	const error = step0 / step1;
	if (error >= Math.SQRT2 * Math.sqrt(5)) step1 *= 10;
	else if (error >= Math.sqrt(10)) step1 *= 5;
	else if (error >= Math.SQRT2) step1 *= 2;
	return stop < start ? -step1 : step1;
}
function tickSpec(start, stop, count) {
	const step = (stop - start) / Math.max(0, count);
	const power = Math.floor(Math.log10(step));
	const error = step / 10 ** power;
	const factor = error >= Math.sqrt(50) ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.sqrt(2) ? 2 : 1;
	let i1, i2, increment;
	if (power < 0) {
		increment = 10 ** -power / factor;
		i1 = Math.round(start * increment);
		i2 = Math.round(stop * increment);
		if (i1 / increment < start) ++i1;
		if (i2 / increment > stop) --i2;
		increment = -increment;
	} else {
		increment = 10 ** power * factor;
		i1 = Math.round(start / increment);
		i2 = Math.round(stop / increment);
		if (i1 * increment < start) ++i1;
		if (i2 * increment > stop) --i2;
	}
	if (i2 < i1 && .5 <= count && count < 2) return tickSpec(start, stop, count * 2);
	return [
		i1,
		i2,
		increment
	];
}
function linearTicks(domain, count = 5) {
	const [start, stop] = domain;
	if (!(count > 0)) return [];
	if (start === stop) return [start];
	const reverse = stop < start;
	const [i1, i2, increment] = reverse ? tickSpec(stop, start, count) : tickSpec(start, stop, count);
	if (!(i2 >= i1) || !Number.isFinite(i1) || !Number.isFinite(i2) || !Number.isFinite(increment)) return [];
	return Array.from({ length: i2 - i1 + 1 }, (_, i) => {
		const index = reverse ? i2 - i : i1 + i;
		return increment < 0 ? index / -increment : index * increment;
	});
}
function sqrt(config) {
	return scalePow({
		...config,
		exponent: .5
	});
}
/**
* Maps a discrete domain to a discrete range, cycling through range values
* if the domain is larger than the range — D3 scaleOrdinal parity.
*/
function ordinal(domain, range) {
	const index = new Map(domain.map((d, i) => [d, i]));
	const n = range.length;
	return (value) => {
		return range[(index.get(value) ?? 0) % n];
	};
}
function point(config) {
	const { domain, range: [r0, r1], padding = .5 } = config;
	const n = domain.length;
	const step = n <= 1 ? 0 : (r1 - r0) / Math.max(1, n - 1 + padding * 2);
	const start = r0 + padding * step;
	const index = new Map(domain.map((d, i) => [d, i]));
	return {
		position: (value) => start + (index.get(value) ?? 0) * step,
		step,
		domain
	};
}
function band(config) {
	const { domain, range: [r0, r1], paddingInner = .1, paddingOuter = .1 } = config;
	const n = domain.length;
	const step = (r1 - r0) / Math.max(1, n - paddingInner + paddingOuter * 2);
	const bandwidth = step * (1 - paddingInner);
	const start = r0 + paddingOuter * step;
	const index = new Map(domain.map((d, i) => [d, i]));
	return {
		position: (value) => start + (index.get(value) ?? 0) * step,
		bandwidth,
		step,
		domain
	};
}
function log(config) {
	const [d0, d1] = config.domain;
	const [r0, r1] = config.range;
	const base = config.base ?? 10;
	const clamp = config.clamp ?? false;
	const logBase = Math.log(base);
	const logFn = (x) => Math.log(x) / logBase;
	const ld0 = logFn(d0);
	const ld1 = logFn(d1);
	const k = (r1 - r0) / (ld1 - ld0);
	return (value) => {
		let t = (logFn(value) - ld0) * k + r0;
		if (clamp) t = r1 > r0 ? Math.max(r0, Math.min(r1, t)) : Math.max(r1, Math.min(r0, t));
		return t;
	};
}
/** Ticks at each power of base within [domain[0], domain[1]]. */
function logTicks(domain, base = 10) {
	const [d0, d1] = domain;
	const logBase = Math.log(base);
	const e0 = Math.floor(Math.log(d0) / logBase);
	const e1 = Math.ceil(Math.log(d1) / logBase);
	const ticks = [];
	for (let e = e0; e <= e1; e++) {
		const t = base ** e;
		if (t >= d0 && t <= d1) ticks.push(t);
	}
	return ticks;
}
function threshold(domain, range) {
	return (value) => {
		let lo = 0;
		let hi = domain.length;
		while (lo < hi) {
			const mid = lo + hi >>> 1;
			if ((domain[mid] ?? 0) <= value) lo = mid + 1;
			else hi = mid;
		}
		return range[lo];
	};
}
/** Linear scale with `.invert()` for reverse lookup (range → domain). */
function linearInvertible(config) {
	const [d0, d1] = config.domain;
	const [r0, r1] = config.range;
	const clamp = config.clamp ?? false;
	const k = (r1 - r0) / (d1 - d0);
	const kInv = (d1 - d0) / (r1 - r0);
	return Object.assign((value) => {
		let t = (value - d0) * k + r0;
		if (clamp) t = r1 > r0 ? Math.max(r0, Math.min(r1, t)) : Math.max(r1, Math.min(r0, t));
		return t;
	}, { invert: (rangeValue) => (rangeValue - r0) * kInv + d0 });
}
/** Expand a [min, max] domain to nice round tick boundaries. */
function niceLinear(domain, count = 5) {
	const [start, stop] = domain;
	const step = tickStep(start, stop, count);
	if (!Number.isFinite(step) || step === 0) return domain;
	return [Math.floor(start / step) * step, Math.ceil(stop / step) * step];
}
/**
* Maps sorted input data to a discrete range by quantile thresholds.
* D3 scaleQuantile parity.
*/
function scaleQuantile(data, range) {
	const sorted = [...data].sort((a, b) => a - b);
	const n = sorted.length;
	const k = range.length;
	return threshold(Array.from({ length: k - 1 }, (_, i) => {
		const idx = (i + 1) / k * (n - 1);
		const lo = Math.floor(idx);
		const hi = Math.ceil(idx);
		const frac = idx - lo;
		return (sorted[lo] ?? 0) * (1 - frac) + (sorted[hi] ?? 0) * frac;
	}), range);
}
/**
* Maps a continuous domain to a discrete range by equal-width steps.
* D3 scaleQuantize parity.
*/
function scaleQuantize(domain, range) {
	const [d0, d1] = domain;
	const n = range.length;
	const step = (d1 - d0) / n;
	return threshold(Array.from({ length: n - 1 }, (_, i) => d0 + (i + 1) * step), range);
}
/**
* Maps a continuous domain to a continuous interpolator (e.g. color).
* D3 scaleSequential parity.
*/
function scaleSequential(domain, interpolator) {
	const [d0, d1] = domain;
	const span = d1 - d0;
	return (value) => {
		return interpolator(span === 0 ? 0 : Math.max(0, Math.min(1, (value - d0) / span)));
	};
}
/**
* Generalised power scale. exp=1 → linear, exp=0.5 → sqrt.
* D3 scalePow parity.
*/
function scalePow(config) {
	const { domain: [d0, d1], range, clamp, exponent = 1 } = config;
	const power = (value) => (value < 0 ? -1 : 1) * Math.abs(value) ** exponent;
	const project = linear({
		domain: [power(d0), power(d1)],
		range,
		clamp
	});
	return (value) => Number.isNaN(value) ? NaN : project(power(value));
}
/**
* Symmetric log scale — handles zero and negative values.
* D3 scaleSymlog parity.
*/
function scaleSymlog(config) {
	const [d0, d1] = config.domain;
	const [r0, r1] = config.range;
	const c = config.constant ?? 1;
	const clamp = config.clamp ?? false;
	const symlog = (x) => Math.sign(x) * Math.log1p(Math.abs(x / c));
	const s0 = symlog(d0);
	const s1 = symlog(d1);
	const k = (r1 - r0) / (s1 - s0);
	return (value) => {
		let t = (symlog(value) - s0) * k + r0;
		if (clamp) t = r1 > r0 ? Math.max(r0, Math.min(r1, t)) : Math.max(r1, Math.min(r0, t));
		return t;
	};
}
/** 1:1 passthrough — value and range are the same space (pixel coords). */
function scaleIdentity() {
	return (value) => value;
}
//#endregion
export { band, linear, linearInvertible, linearTicks, log, logTicks, niceLinear, ordinal, point, scaleIdentity, scalePow, scaleQuantile, scaleQuantize, scaleSequential, scaleSymlog, sqrt, threshold };
