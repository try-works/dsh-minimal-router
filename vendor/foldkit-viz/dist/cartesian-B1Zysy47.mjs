import { bin } from "./math/bin.mjs";
import { line } from "./shape/line.mjs";
import { a as resolveDomain, i as finiteCoordinate, n as axisTicks, r as chartLayout, t as acceptsValue } from "./layout-C-Vjspnw.mjs";
//#region src/chart/geometry.ts
const LINEAR = { type: "linear" };
function samples(data, accessors, config, defined) {
	const keys = /* @__PURE__ */ new Set();
	const xScale = config.xScale ?? LINEAR, yScale = config.yScale ?? LINEAR;
	return data.map((datum, index) => {
		const key = accessors.datumKey(datum, index);
		if (keys.has(key)) throw new RangeError(`Duplicate datum key: ${key}`);
		keys.add(key);
		const x = accessors.x(datum, index), y = accessors.y(datum, index);
		return {
			datum,
			key,
			seriesKey: accessors.seriesKey(datum, index),
			x,
			y,
			defined: acceptsValue(xScale, x) && acceptsValue(yScale, y) && (defined?.(datum, index) ?? true)
		};
	});
}
function project(data, config) {
	const finite = data.filter((d) => d.defined);
	const xScale = config.xScale ?? LINEAR, yScale = config.yScale ?? LINEAR;
	const layout = chartLayout(config.frame, resolveDomain(finite.map((d) => d.x), config.xDomain, config.includeZero?.x, xScale), resolveDomain(finite.map((d) => d.y), config.yDomain, config.includeZero?.y, yScale), {
		x: xScale,
		y: yScale
	});
	return {
		layout,
		points: finite.map((d) => ({
			datum: d.datum,
			key: d.key,
			seriesKey: d.seriesKey,
			x: finiteCoordinate(layout.x(d.x)),
			y: finiteCoordinate(layout.y(d.y))
		})),
		xTicks: axisTicks(layout.xDomain, layout.x, config.xTickCount, xScale),
		yTicks: axisTicks(layout.yDomain, layout.y, config.yTickCount, yScale)
	};
}
function scatterGeometry(data, accessors, config) {
	return project(samples(data, accessors, config), config);
}
function lineGeometry(data, accessors, config) {
	const raw = samples(data, accessors, config, config.defined);
	const geometry = project(raw, config);
	const byKey = new Map(geometry.points.map((point) => [point.key, point]));
	const groups = /* @__PURE__ */ new Map();
	for (const datum of raw) {
		const group = groups.get(datum.seriesKey) ?? [];
		group.push(datum);
		groups.set(datum.seriesKey, group);
	}
	const series = Array.from(groups, ([key, group]) => {
		const points = [];
		const coordinates = [];
		for (const datum of group) {
			const point = byKey.get(datum.key);
			if (point === void 0) coordinates.push([NaN, NaN]);
			else {
				points.push(point);
				coordinates.push([point.x, point.y]);
			}
		}
		const path = line(coordinates, {
			curve: config.curve,
			defined: (p) => Number.isFinite(p[0]) && Number.isFinite(p[1])
		}) ?? "";
		if (/NaN|Infinity/.test(path)) throw new RangeError("Chart path coordinates must remain finite after curve calculation");
		return {
			key,
			points,
			path
		};
	});
	return {
		...geometry,
		series
	};
}
function histogramGeometry(data, value, config) {
	const raw = data.map((datum) => ({
		datum,
		value: value(datum)
	})).filter((d) => Number.isFinite(d.value));
	const domain = resolveDomain(raw.map((d) => d.value), config.domain);
	const lo = Math.min(...domain), hi = Math.max(...domain);
	const gap = config.gap ?? 0;
	if (!Number.isFinite(gap) || gap < 0) throw new RangeError("Histogram gap must be finite and non-negative");
	let thresholds;
	if (config.binCount !== void 0) {
		if (!Number.isInteger(config.binCount) || config.binCount <= 0) throw new RangeError("Histogram bin count must be a positive integer");
		thresholds = lo === hi ? [] : Array.from({ length: config.binCount - 1 }, (_, i) => lo + (hi - lo) * ((i + 1) / config.binCount));
		if (!thresholds.every((t, i) => Number.isFinite(t) && t > lo && t < hi && (i === 0 || t > (thresholds[i - 1] ?? lo)))) throw new RangeError("Histogram bin thresholds cannot be represented distinctly within this domain");
	} else {
		thresholds = config.thresholds;
		if (!thresholds.every((t, i) => Number.isFinite(t) && (i === 0 || t > (thresholds[i - 1] ?? -Infinity)))) throw new RangeError("Histogram thresholds must be finite and strictly increasing");
	}
	const buckets = raw.length === 0 ? [] : bin(raw, {
		domain: [lo, hi],
		value: (d) => d.value,
		thresholds
	});
	const maxCount = buckets.reduce((max, bucket) => Math.max(max, bucket.count), 0);
	const layout = chartLayout(config.frame, domain, [0, Math.max(1, maxCount)]);
	return {
		layout,
		bins: buckets.map((bucket) => {
			const left = finiteCoordinate(Math.min(layout.x(bucket.x0), layout.x(bucket.x1)));
			const right = finiteCoordinate(Math.max(layout.x(bucket.x0), layout.x(bucket.x1)));
			const y = finiteCoordinate(layout.y(bucket.count));
			return {
				key: `${bucket.x0}:${bucket.x1}`,
				x0: bucket.x0,
				x1: bucket.x1,
				count: bucket.count,
				values: bucket.values.map((d) => d.datum),
				x: left,
				y,
				width: Math.max(0, right - left - gap),
				height: finiteCoordinate(layout.y(0) - y)
			};
		}),
		xTicks: axisTicks(domain, layout.x, config.xTickCount),
		yTicks: axisTicks(layout.yDomain, layout.y, config.yTickCount)
	};
}
//#endregion
export { lineGeometry as n, scatterGeometry as r, histogramGeometry as t };
