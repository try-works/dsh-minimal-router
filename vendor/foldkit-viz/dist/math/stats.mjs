//#region src/math/stats.ts
function quantile(sorted, p) {
	const n = sorted.length;
	if (n === 0) return NaN;
	if (p <= 0 || n < 2) return sorted[0];
	if (p >= 1) return sorted[n - 1];
	const i = (n - 1) * p;
	const lo = Math.floor(i);
	const h = i - lo;
	return sorted[lo] * (1 - h) + sorted[lo + 1] * h;
}
function epanechnikov(u) {
	return Math.abs(u) <= 1 ? .75 * (1 - u * u) : 0;
}
function silvermanBandwidth(values) {
	const sorted = [...values].sort((a, b) => a - b);
	const n = sorted.length;
	if (n < 2) return 1;
	const mean = sorted.reduce((s, v) => s + v, 0) / n;
	const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
	const sigma = Math.sqrt(variance);
	const iqr = quantile(sorted, .75) - quantile(sorted, .25);
	return .9 * Math.min(sigma, iqr / 1.34) * n ** -.2;
}
function kde(data, thresholds, bandwidth) {
	const n = data.length;
	const h = bandwidth > 0 ? bandwidth : 1;
	return thresholds.map((t) => {
		let sum = 0;
		for (const x of data) sum += epanechnikov((t - x) / h);
		return {
			value: t,
			density: sum / (n * h)
		};
	});
}
function boxStats(values) {
	const sorted = [...values].sort((a, b) => a - b);
	const min = sorted[0];
	const max = sorted[sorted.length - 1];
	const q1 = quantile(sorted, .25);
	const median = quantile(sorted, .5);
	const q3 = quantile(sorted, .75);
	const iqr = q3 - q1;
	const fenceLow = Math.max(min, q1 - 1.5 * iqr);
	const fenceHigh = Math.min(max, q3 + 1.5 * iqr);
	return {
		min,
		q1,
		median,
		q3,
		max,
		iqr,
		fenceLow,
		fenceHigh,
		outliers: sorted.filter((v) => v < fenceLow || v > fenceHigh)
	};
}
const probability = (p) => {
	if (!(p > 0 && p < 1)) throw new RangeError("Probability must be strictly between 0 and 1");
	return p;
};
const A = [
	-39.69683028665376,
	220.9460984245205,
	-275.9285104469687,
	138.357751867269,
	-30.66479806614716,
	2.506628277459239
];
const B = [
	-54.47609879822406,
	161.5858368580409,
	-155.6989798598866,
	66.80131188771972,
	-13.28068155288572
];
const C = [
	-.007784894002430293,
	-.3223964580411365,
	-2.400758277161838,
	-2.549732539343734,
	4.374664141464968,
	2.938163982698783
];
const D = [
	.007784695709041462,
	.3224671290700398,
	2.445134137142996,
	3.754408661907416
];
const polynomial = (coefficients, x) => coefficients.reduce((sum, c) => sum * x + c, 0);
/** The standard normal quantile: the z with P(Z <= z) = p. */
function normalQuantile(p) {
	probability(p);
	const low = .02425;
	if (p < low) {
		const q = Math.sqrt(-2 * Math.log(p));
		return polynomial(C, q) / (polynomial(D, q) * q + 1);
	}
	if (p > 1 - low) return -normalQuantile(1 - p);
	const q = p - .5;
	const r = q * q;
	return polynomial(A, r) * q / (polynomial(B, r) * r + 1);
}
const LANCZOS = [
	.9999999999998099,
	676.5203681218851,
	-1259.1392167224028,
	771.3234287776531,
	-176.6150291621406,
	12.507343278686905,
	-.13857109526572012,
	9984369578019572e-21,
	1.5056327351493116e-7
];
function logGamma(x) {
	if (x < .5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x);
	const z = x - 1;
	let sum = LANCZOS[0] ?? 0;
	for (let i = 1; i < LANCZOS.length; i += 1) sum += (LANCZOS[i] ?? 0) / (z + i);
	const t = z + 7.5;
	return .5 * Math.log(2 * Math.PI) + (z + .5) * Math.log(t) - t + Math.log(sum);
}
/** Continued fraction for the incomplete beta function (modified Lentz). */
function betaFraction(a, b, x) {
	const tiny = 1e-300;
	let c = 1;
	let d = 1 - (a + b) * x / (a + 1);
	if (Math.abs(d) < tiny) d = tiny;
	d = 1 / d;
	let h = d;
	for (let m = 1; m <= 300; m += 1) {
		const m2 = 2 * m;
		let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
		d = 1 + aa * d;
		if (Math.abs(d) < tiny) d = tiny;
		c = 1 + aa / c;
		if (Math.abs(c) < tiny) c = tiny;
		d = 1 / d;
		h *= d * c;
		aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
		d = 1 + aa * d;
		if (Math.abs(d) < tiny) d = tiny;
		c = 1 + aa / c;
		if (Math.abs(c) < tiny) c = tiny;
		d = 1 / d;
		const step = d * c;
		h *= step;
		if (Math.abs(step - 1) < 1e-15) break;
	}
	return h;
}
/** The regularised incomplete beta function I_x(a, b). */
function incompleteBeta(x, a, b) {
	if (x <= 0) return 0;
	if (x >= 1) return 1;
	const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
	return x < (a + 1) / (a + b + 2) ? front * betaFraction(a, b, x) / a : 1 - front * betaFraction(b, a, 1 - x) / b;
}
/** P(T <= t) for Student's t with `df` degrees of freedom. */
function studentTCdf(t, df) {
	const tail = .5 * incompleteBeta(df / (df + t * t), df / 2, .5);
	return t >= 0 ? 1 - tail : tail;
}
/** Student's t quantile: the t with P(T <= t) = p for `df` degrees of freedom. */
function studentTQuantile(p, df) {
	probability(p);
	if (!Number.isFinite(df) || df <= 0) throw new RangeError("Degrees of freedom must be finite and positive");
	if (p === .5) return 0;
	if (p < .5) return -studentTQuantile(1 - p, df);
	let hi = 1;
	while (studentTCdf(hi, df) < p) hi *= 2;
	let lo = 0;
	for (let i = 0; i < 200 && hi - lo > 1e-12 * hi; i += 1) {
		const mid = (lo + hi) / 2;
		if (studentTCdf(mid, df) < p) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
}
/** Empirical CDF: one step per distinct finite value, p the share of values at or below it. */
function ecdf(values) {
	const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
	const steps = [];
	sorted.forEach((x, index) => {
		if (sorted[index + 1] !== x) steps.push({
			x,
			p: (index + 1) / sorted.length
		});
	});
	return steps;
}
/** Normal QQ pairs: sorted finite samples against normal quantiles at (i - 0.5) / n. */
function qqNormal(values) {
	const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
	return sorted.map((sample, index) => ({
		theoretical: normalQuantile((index + .5) / sorted.length),
		sample
	}));
}
const reducers = {
	mean: (w) => w.reduce((s, v) => s + v, 0) / w.length,
	sum: (w) => w.reduce((s, v) => s + v, 0),
	min: (w) => Math.min(...w),
	max: (w) => Math.max(...w),
	median: (w) => quantile([...w].sort((a, b) => a - b), .5)
};
/**
* Reduces a sliding window at each position. Incomplete windows, and windows
* holding a non-finite value, are NaN, which charts omit and lines break at.
*/
function movingWindow(values, options) {
	const { size } = options;
	if (!Number.isInteger(size) || size < 1) throw new RangeError("Window size must be a positive integer");
	const before = options.anchor === "centre" ? Math.floor((size - 1) / 2) : size - 1;
	const after = size - 1 - before;
	const reduce = reducers[options.reduce];
	return values.map((_, index) => {
		const start = index - before, end = index + after;
		if (!options.partial && (start < 0 || end >= values.length)) return NaN;
		const span = values.slice(Math.max(0, start), Math.min(values.length, end + 1));
		return span.every(Number.isFinite) ? reduce(span) : NaN;
	});
}
//#endregion
export { boxStats, ecdf, kde, movingWindow, normalQuantile, qqNormal, quantile, silvermanBandwidth, studentTQuantile };
