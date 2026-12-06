import { linear, linearTicks, log, scalePow, scaleSymlog } from "./math/scale.mjs";
import { siFormat } from "./math/format.mjs";
import { timeTickFormat, timeTicks, utcTickFormat, utcTicks } from "./math/time.mjs";
//#region src/chart/layout.ts
const LINEAR = { type: "linear" };
const logBase = (scale) => {
	const base = scale.base ?? 10;
	if (!Number.isFinite(base) || base <= 0 || base === 1) throw new RangeError("Log axis base must be finite, positive and not one");
	return base;
};
function validateScale(scale) {
	switch (scale.type) {
		case "log":
			logBase(scale);
			break;
		case "symlog":
			if (scale.constant !== void 0 && (!Number.isFinite(scale.constant) || scale.constant <= 0)) throw new RangeError("Symlog axis constant must be finite and positive");
			break;
		case "pow":
			if (!Number.isFinite(scale.exponent) || scale.exponent === 0) throw new RangeError("Power axis exponent must be finite and non-zero");
			break;
		default: break;
	}
	return scale;
}
/** Whether a value can be placed on the axis. Log axes take positive values only. */
function acceptsValue(scale, value) {
	return Number.isFinite(value) && (scale.type !== "log" || value > 0);
}
function validateDomain(domain) {
	if (!domain.every(Number.isFinite) || !Number.isFinite(domain[1] - domain[0])) throw new RangeError("Chart domain must have finite endpoints and span");
	return domain;
}
function validateScaleDomain(domain, scale) {
	validateDomain(domain);
	if (scale.type === "log" && !(domain[0] > 0 && domain[1] > 0)) throw new RangeError("Log axis domain must be positive");
	return domain;
}
/** Automatic extent policy; explicit domains retain direction and equal endpoints. */
function resolveDomain(values, explicit, includeZero = false, scale = LINEAR) {
	validateScale(scale);
	if (scale.type === "log" && includeZero) throw new RangeError("A log axis cannot include zero");
	if (explicit !== void 0) return validateScaleDomain(explicit, scale);
	const accepted = values.filter((value) => acceptsValue(scale, value));
	if (scale.type === "log") {
		const base = logBase(scale);
		if (accepted.length === 0) return [1, base];
		let lo = Number.POSITIVE_INFINITY, hi = Number.NEGATIVE_INFINITY;
		for (const value of accepted) {
			if (value < lo) lo = value;
			if (value > hi) hi = value;
		}
		return validateScaleDomain(lo === hi ? [lo / base, lo * base] : [lo, hi], scale);
	}
	if (accepted.length === 0) return [0, 1];
	let lo = includeZero ? 0 : Infinity;
	let hi = includeZero ? 0 : -Infinity;
	for (const value of accepted) {
		lo = Math.min(lo, value);
		hi = Math.max(hi, value);
	}
	if (lo === hi) {
		const padding = Math.max(Math.abs(lo) * .1, 1);
		lo -= padding;
		hi += padding;
	}
	return validateDomain([lo, hi]);
}
function projection(scale, domain, range) {
	if (domain[0] === domain[1] && scale.type !== "linear") {
		const middle = (range[0] + range[1]) / 2;
		return () => middle;
	}
	switch (scale.type) {
		case "linear":
		case "time": return linear({
			domain,
			range
		});
		case "log": return log({
			domain,
			range,
			base: logBase(scale)
		});
		case "symlog": return scaleSymlog({
			domain,
			range,
			constant: scale.constant ?? 1
		});
		case "pow": return scalePow({
			domain,
			range,
			exponent: scale.exponent
		});
	}
}
function chartLayout(frame, xDomain, yDomain, scales = {}) {
	const { width, height, margins } = frame;
	if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new RangeError("Chart frame dimensions must be finite and positive");
	if (!Object.values(margins).every((v) => Number.isFinite(v) && v >= 0)) throw new RangeError("Chart margins must be finite and non-negative");
	const plot = {
		left: margins.left,
		right: width - margins.right,
		top: margins.top,
		bottom: height - margins.bottom,
		width: width - margins.left - margins.right,
		height: height - margins.top - margins.bottom
	};
	if (plot.width <= 0 || plot.height <= 0) throw new RangeError("Chart frame margins must leave positive plot space");
	const xScale = validateScale(scales.x ?? LINEAR);
	const yScale = validateScale(scales.y ?? LINEAR);
	return {
		frame,
		plot,
		xDomain: validateScaleDomain(xDomain, xScale),
		yDomain: validateScaleDomain(yDomain, yScale),
		xScale,
		yScale,
		x: projection(xScale, xDomain, [plot.left, plot.right]),
		y: projection(yScale, yDomain, [plot.bottom, plot.top])
	};
}
/** Beyond this many decimals, labels switch to exponent notation, such as "2e-9". */
const MAX_FIXED_DECIMALS = 6;
/**
* Fixed decimals from the tick step, grouped the same way on every machine.
* A finer step gives exponent labels, with enough significant digits that
* neighbouring ticks stay distinct.
*/
function linearLabels(values) {
	const step = values.length > 1 ? Math.abs((values[1] ?? 0) - (values[0] ?? 0)) : 0;
	const decimals = step > 0 ? Math.max(0, -Math.floor(Math.log10(step) + 1e-12)) : 0;
	if (decimals > MAX_FIXED_DECIMALS) {
		const largest = Math.max(...values.map(Math.abs));
		const digits = Math.min(20, Math.max(0, Math.floor(Math.log10(largest) + 1e-12) - Math.floor(Math.log10(step) + 1e-12)));
		return values.map((value) => value === 0 ? "0" : value.toExponential(digits).replace(/\.?0+e/, "e").replace("e+", "e"));
	}
	return values.map((value) => {
		const text = value.toLocaleString("en-US", {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals
		});
		return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
	});
}
/** Powers of the base, or whole multiples of them when fewer than two powers fit. */
function logTickValues(lo, hi, base) {
	const e0 = Math.floor(Math.log(lo) / Math.log(base));
	const e1 = Math.ceil(Math.log(hi) / Math.log(base));
	const powers = [];
	for (let e = e0; e <= e1; e += 1) {
		const value = base ** e;
		if (value >= lo && value <= hi) powers.push(value);
	}
	if (powers.length >= 2 || base < 2) return powers;
	const multiples = [];
	for (let e = e0; e <= e1; e += 1) for (let k = 1; k < base; k += 1) {
		const value = k * base ** e;
		if (value >= lo && value <= hi) multiples.push(value);
	}
	return multiples;
}
function tickValues(domain, count, scale) {
	const [start, end] = domain;
	if (start === end) return [start];
	const lo = Math.min(start, end), hi = Math.max(start, end);
	let values;
	switch (scale.type) {
		case "log":
			values = logTickValues(lo, hi, logBase(scale));
			break;
		case "time": {
			const dates = [new Date(lo), new Date(hi)];
			values = (scale.zone === "local" ? timeTicks(dates, count) : utcTicks(dates, count)).map((date) => date.getTime());
			break;
		}
		default: values = linearTicks([lo, hi], count);
	}
	return start < end ? values : [...values].reverse();
}
function tickLabels(values, scale) {
	switch (scale.type) {
		case "log": {
			const base = logBase(scale);
			const isPower = (value) => base ** Math.round(Math.log(value) / Math.log(base)) === value;
			return values.map((value) => isPower(value) ? siFormat(value) : "");
		}
		case "time": return values.map((value) => scale.zone === "local" ? timeTickFormat(new Date(value)) : utcTickFormat(new Date(value)));
		default: return linearLabels(values);
	}
}
function axisTicks(domain, project, count = 5, scale = LINEAR) {
	if (!Number.isInteger(count) || count < 2) throw new RangeError("Chart tick count must be an integer of at least two");
	validateScale(scale);
	const values = tickValues(domain, count, scale);
	const labels = tickLabels(values, scale);
	return values.map((value, index) => ({
		value,
		position: finiteCoordinate(project(value)),
		label: labels[index] ?? ""
	}));
}
function finiteCoordinate(value) {
	if (!Number.isFinite(value)) throw new RangeError("Chart coordinate must be finite; check domain and datum magnitude");
	return value;
}
//#endregion
export { resolveDomain as a, finiteCoordinate as i, axisTicks as n, chartLayout as r, acceptsValue as t };
