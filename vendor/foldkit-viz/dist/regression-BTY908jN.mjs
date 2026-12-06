import { studentTQuantile } from "./math/stats.mjs";
//#region src/math/regression-input-error.ts
/** An invalid input that prevents a polynomial fit or confidence interval. */
var RegressionInputError = class extends RangeError {};
//#endregion
//#region src/math/regression.ts
const pairsOf = (data, accessors) => data.map((datum, index) => ({
	x: accessors.x(datum, index),
	y: accessors.y(datum, index)
})).filter((pair) => Number.isFinite(pair.x) && Number.isFinite(pair.y));
/** Gauss–Jordan inverse with partial pivoting; throws on a singular matrix. */
function invert(matrix) {
	const size = matrix.length;
	const rows = matrix.map((row, i) => [...row, ...matrix.map((_, j) => i === j ? 1 : 0)]);
	const scale = Math.max(...matrix.flat().map(Math.abs), 1);
	for (let col = 0; col < size; col += 1) {
		let pivot = col;
		for (let r = col + 1; r < size; r += 1) if (Math.abs(rows[r]?.[col] ?? 0) > Math.abs(rows[pivot]?.[col] ?? 0)) pivot = r;
		const pivotRow = rows[pivot] ?? [];
		const value = pivotRow[col] ?? 0;
		if (Math.abs(value) < 1e-12 * scale) throw new RegressionInputError("Regression is singular: x needs more distinct values for this degree");
		rows[pivot] = rows[col] ?? [];
		rows[col] = pivotRow.map((v) => v / value);
		for (let r = 0; r < size; r += 1) {
			if (r === col) continue;
			const factor = rows[r]?.[col] ?? 0;
			rows[r] = (rows[r] ?? []).map((v, c) => v - factor * (rows[col]?.[c] ?? 0));
		}
	}
	return rows.map((row) => row.slice(size));
}
const binomial = (n, k) => {
	let result = 1;
	for (let i = 1; i <= k; i += 1) result = result * (n - k + i) / i;
	return result;
};
/** Least-squares polynomial fit of the given degree, with confidence intervals for the mean. */
function polynomialRegression(data, accessors, options) {
	const { degree } = options;
	if (!Number.isInteger(degree) || degree < 1) throw new RegressionInputError("Regression degree must be a positive integer");
	const pairs = pairsOf(data, accessors);
	const terms = degree + 1;
	if (pairs.length <= terms) throw new RegressionInputError(`A degree ${degree} fit needs more than ${terms} points`);
	const mean = pairs.reduce((s, p) => s + p.x, 0) / pairs.length;
	const spread = Math.max(...pairs.map((p) => Math.abs(p.x - mean))) || 1;
	const basis = (x) => {
		const u = (x - mean) / spread;
		return Array.from({ length: terms }, (_, k) => u ** k);
	};
	const rows = pairs.map((p) => basis(p.x));
	const inverse = invert(Array.from({ length: terms }, (_, i) => Array.from({ length: terms }, (_, j) => rows.reduce((s, r) => s + (r[i] ?? 0) * (r[j] ?? 0), 0))));
	const moments = Array.from({ length: terms }, (_, i) => rows.reduce((s, r, index) => s + (r[i] ?? 0) * (pairs[index]?.y ?? 0), 0));
	const beta = inverse.map((row) => row.reduce((s, v, j) => s + v * (moments[j] ?? 0), 0));
	const evaluate = (x) => basis(x).reduce((s, v, k) => s + v * (beta[k] ?? 0), 0);
	const meanY = pairs.reduce((s, p) => s + p.y, 0) / pairs.length;
	const sse = pairs.reduce((s, p) => s + (p.y - evaluate(p.x)) ** 2, 0);
	const sst = pairs.reduce((s, p) => s + (p.y - meanY) ** 2, 0);
	const df = pairs.length - terms;
	const variance = sse / df;
	return {
		degree,
		coefficients: Array.from({ length: terms }, (_, power) => {
			let sum = 0;
			for (let k = power; k < terms; k += 1) sum += (beta[k] ?? 0) * binomial(k, power) * (-mean) ** (k - power) / spread ** k;
			return sum;
		}),
		n: pairs.length,
		rSquared: sst === 0 ? sse === 0 ? 1 : 0 : 1 - sse / sst,
		residualStandardError: Math.sqrt(variance),
		predict: evaluate,
		interval: (x, level = .95) => {
			if (!(level > 0 && level < 1)) throw new RegressionInputError("Confidence level must be in (0, 1)");
			const v = basis(x);
			const leverage = v.reduce((s, vi, i) => s + vi * (inverse[i] ?? []).reduce((t, m, j) => t + m * (v[j] ?? 0), 0), 0);
			const half = studentTQuantile(1 - (1 - level) / 2, df) * Math.sqrt(variance * leverage);
			const fit = evaluate(x);
			return {
				fit,
				lower: fit - half,
				upper: fit + half
			};
		}
	};
}
/** Ordinary least-squares straight line: `coefficients` are [intercept, slope]. */
function linearRegression(data, accessors) {
	return polynomialRegression(data, accessors, { degree: 1 });
}
const tricube = (u) => u >= 1 ? 0 : (1 - u ** 3) ** 3;
const bisquare = (u) => u >= 1 ? 0 : (1 - u * u) ** 2;
/**
* Cleveland's LOESS: a weighted local linear fit at each point, with optional
* robustness iterations. Returns the smoothed curve sorted by x.
*/
function loess(data, accessors, options = {}) {
	const bandwidth = options.bandwidth ?? .3;
	const iterations = options.iterations ?? 2;
	if (!(bandwidth > 0 && bandwidth <= 1)) throw new RangeError("LOESS bandwidth must be in (0, 1]");
	if (!Number.isInteger(iterations) || iterations < 0) throw new RangeError("LOESS iterations must be a non-negative integer");
	const pairs = pairsOf(data, accessors).sort((a, b) => a.x - b.x);
	const n = pairs.length;
	if (n < 2) return pairs;
	const span = Math.min(n, Math.max(2, Math.floor(bandwidth * n)));
	const xs = pairs.map((p) => p.x), ys = pairs.map((p) => p.y);
	let robustness = xs.map(() => 1);
	let fitted = [];
	const localFit = (i, left, right, radius, weight) => {
		const xi = xs[i] ?? 0;
		let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
		for (let j = left; j <= right; j += 1) {
			const xj = xs[j] ?? 0, yj = ys[j] ?? 0;
			const w = (radius === 0 ? 1 : tricube(Math.abs(xj - xi) / radius)) * (weight[j] ?? 0);
			sw += w;
			swx += w * xj;
			swy += w * yj;
			swxx += w * xj * xj;
			swxy += w * xj * yj;
		}
		if (sw <= 0) return void 0;
		const mx = swx / sw, my = swy / sw;
		const varX = swxx / sw - mx * mx;
		return my + (Math.abs(varX) < 1e-12 * Math.max(1, mx * mx) ? 0 : (swxy / sw - mx * my) / varX) * (xi - mx);
	};
	const unit = xs.map(() => 1);
	for (let pass = 0; pass <= iterations; pass += 1) {
		fitted = [];
		let left = 0;
		for (let i = 0; i < n; i += 1) {
			const xi = xs[i] ?? 0;
			while (left + span < n && xi - (xs[left] ?? 0) > (xs[left + span] ?? 0) - xi) left += 1;
			const right = left + span - 1;
			const radius = Math.max(xi - (xs[left] ?? 0), (xs[right] ?? 0) - xi);
			fitted.push(localFit(i, left, right, radius, robustness) ?? localFit(i, left, right, radius, unit) ?? ys[i] ?? 0);
		}
		if (pass === iterations) break;
		const residuals = ys.map((y, i) => Math.abs(y - (fitted[i] ?? 0)));
		const median = [...residuals].sort((a, b) => a - b)[Math.floor((n - 1) / 2)] ?? 0;
		if (median === 0) break;
		robustness = residuals.map((r) => bisquare(r / (6 * median)));
	}
	return xs.map((x, i) => ({
		x,
		y: fitted[i] ?? 0
	}));
}
//#endregion
export { RegressionInputError as i, loess as n, polynomialRegression as r, linearRegression as t };
