import { bin } from "./math/bin.mjs";
import { geoAlbers, geoEquirectangular, geoGraticule, geoMercator, geoNaturalEarth1, geoOrthographic, geoPath } from "./shape/geo.mjs";
import { rectBins } from "./math/bin2d.mjs";
import { C as withTitle, S as titlesOf, _ as paintOf, b as requireScale, c as fieldOf, f as isFlag, g as numeric, h as keysOf, l as highlightFactors, m as isText, p as isNumber, s as fail, x as spanOf, y as read } from "./format-Cttn5eev.mjs";
//#region src/plot/geo.ts
/**
* Maps: a projection fitted to the geo marks in each facet, GeoJSON features
* drawn as paths, a graticule, and dots and text placed by longitude (x) and
* latitude (y) through the projection.
*/
const PROJECTIONS = {
	equirectangular: geoEquirectangular,
	mercator: geoMercator,
	naturalEarth1: geoNaturalEarth1,
	orthographic: geoOrthographic,
	albers: geoAlbers
};
const isProjectionType = (value) => isText(value) && Object.hasOwn(PROJECTIONS, value);
function validateProjection(spec) {
	const projection = spec.projection;
	if (projection === void 0) return;
	const type = projection.type;
	if (!isProjectionType(type)) fail("projection.type", `unknown projection "${String(type)}"; expected one of ${Object.keys(PROJECTIONS).join(", ")}`);
	if (projection.zoom !== void 0 && !(projection.zoom > 0)) fail("projection.zoom", "must be positive");
	if (spec.coordinates === "polar") fail("projection", "a projected plot cannot also be polar");
}
/** The features a geo mark draws, as a list. */
function featuresOf(object) {
	if (object.type === "FeatureCollection") return object.features;
	return [object];
}
/** A feature's identity: its id, when it has one. */
const idOf = (object) => {
	const id = Object.entries(object).find(([key]) => key === "id")?.[1];
	return isText(id) || isNumber(id) ? id : null;
};
const scalar = (value) => value === null || isText(value) || isNumber(value) || isFlag(value);
/** One row per feature: its scalar properties, and its id as `id`. */
function geoRows(mark) {
	return featuresOf(mark.features).map((object) => {
		const properties = object.type === "Feature" ? object.properties ?? {} : {};
		const values = Object.entries(properties).filter((entry) => scalar(entry[1]));
		return Object.fromEntries([["id", idOf(object)], ...values]);
	});
}
/**
* The projection for a facet: fitted to every geo mark's features (or the
* whole sphere when there are none), then zoomed about `center`.
*/
function fitProjection(spec, bounds) {
	const options = spec.projection;
	if (options === void 0) return null;
	const base = PROJECTIONS[options.type]();
	const features = [];
	for (const mark of spec.marks) if (mark.mark === "geo") {
		for (const object of featuresOf(mark.features)) if (object.type === "Feature") features.push(object);
		else if (object.type !== "Sphere") features.push({
			type: "Feature",
			geometry: object
		});
	}
	const pad = 4;
	const fitted = base.fitExtent([[bounds.left + pad, bounds.top + pad], [bounds.right - pad, bounds.bottom - pad]], features.length === 0 ? { type: "Sphere" } : {
		type: "FeatureCollection",
		features
	});
	const zoom = options.zoom ?? 1;
	const mid = [bounds.left + bounds.width / 2, bounds.top + bounds.height / 2];
	const [tx, ty] = fitted._translate;
	const scaled = fitted.withScale(fitted._scale * zoom).withTranslate([mid[0] - zoom * (mid[0] - tx), mid[1] - zoom * (mid[1] - ty)]);
	if (options.center === void 0) return scaled;
	const [cx, cy] = scaled(options.center[0], options.center[1]);
	const [sx, sy] = scaled._translate;
	return scaled.withTranslate([sx + mid[0] - cx, sy + mid[1] - cy]);
}
const round = (n) => Math.round(n * 100) / 100;
function geoGraphics(mark, rows, path, index, context, project) {
	const draw = geoPath(project);
	const objects = featuresOf(mark.features);
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const dims = highlightFactors(rows, mark.highlight, path);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "none");
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, mark.fill === void 0 ? "currentColor" : "none");
	return objects.flatMap((object, i) => {
		const d = draw(object);
		if (d === "") return [];
		return [{
			kind: "path",
			key: keys[i] ?? `${index}:${i}`,
			d,
			fill: fills[i] ?? "none",
			stroke: strokes[i] ?? "none",
			strokeWidth: mark.strokeWidth ?? .5,
			opacity: (mark.opacity ?? 1) * (dims[i] ?? 1),
			...withTitle(titles[i])
		}];
	});
}
function graticuleGraphics(mark, path, index, context, project) {
	const step = mark.step ?? 30;
	if (!(step > 0 && step <= 90)) fail(`${path}.step`, "must be in (0, 90]");
	const stroke = paintOf([{}], mark.stroke, `${path}.stroke`, context, "currentColor")[0] ?? "currentColor";
	return [{
		kind: "path",
		key: `${index}:graticule`,
		d: geoPath(project)(geoGraticule(step)),
		fill: "none",
		stroke,
		strokeWidth: mark.strokeWidth ?? .5,
		opacity: mark.opacity ?? .25
	}];
}
/** Dot and text marks in a projected plot: x is longitude and y latitude. */
function projectedGraphics(mark, rows, path, index, context, project, channel) {
	if (mark.mark !== "dot" && mark.mark !== "text") return fail(path, `the ${mark.mark} mark cannot be drawn on a projected map`);
	const xs = read(rows, channel("x") ?? "", `${path}.x`), ys = read(rows, channel("y") ?? "", `${path}.y`);
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const dims = highlightFactors(rows, mark.highlight, path);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
	const opacity = mark.opacity ?? 1;
	const texts = mark.mark === "text" ? read(rows, mark.text, `${path}.text`) : [];
	const sizes = mark.mark === "dot" && mark.r !== void 0 ? read(rows, mark.r, `${path}.r`) : void 0;
	const constantSize = mark.mark === "dot" && mark.r !== void 0 && !isText(mark.r);
	const strokes = paintOf(rows, mark.mark === "dot" ? mark.stroke : void 0, `${path}.stroke`, context, "none");
	return rows.flatMap((_, i) => {
		const lng = numeric(xs[i] ?? null), lat = numeric(ys[i] ?? null);
		if (!Number.isFinite(lng) || !Number.isFinite(lat)) return [];
		const [px, py] = project(lng, lat);
		if (!Number.isFinite(px) || !Number.isFinite(py)) return [];
		const key = keys[i] ?? `${index}:${i}`;
		if (mark.mark === "text") {
			const text = texts[i];
			if (text === null || text === void 0) return [];
			return [{
				kind: "text",
				key,
				x: round(px + (mark.dx ?? 0)),
				y: round(py + (mark.dy ?? 0)),
				text: String(text),
				fill: fills[i] ?? "currentColor",
				anchor: mark.anchor ?? "middle",
				opacity: opacity * (dims[i] ?? 1)
			}];
		}
		const size = sizes?.[i] ?? null;
		return [{
			kind: "circle",
			key,
			cx: round(px),
			cy: round(py),
			r: sizes === void 0 ? 3 : constantSize ? numeric(size) : context.size(size),
			fill: fills[i] ?? "currentColor",
			stroke: strokes[i] ?? "none",
			strokeWidth: mark.strokeWidth ?? 1,
			opacity: opacity * (dims[i] ?? 1),
			...withTitle(titles[i])
		}];
	});
}
//#endregion
//#region src/plot/marks-rect.ts
/**
* The rect mark, and the bin transform that feeds it. A rect spans x1 to x2
* and y1 to y2 on continuous axes. Binning turns raw rows into one row per
* bin before scales are resolved: a histogram from `x` alone, or a
* two-dimensional histogram from `x` and `y`.
*/
const X1 = "x1", X2 = "x2", Y1 = "y1", Y2 = "y2";
const REDUCERS = ["count", "proportion"];
const isReducer = (value) => REDUCERS.some((r) => r === value);
const isBinned = (mark) => mark.transform !== void 0;
function validateRect(mark, path) {
	if (mark.prebinned !== void 0) {
		if (isBinned(mark)) fail(`${path}.prebinned`, "already reduced bins cannot be binned again");
		if (mark.x1 === void 0) fail(`${path}.x1`, "already reduced bins need a starting edge");
	}
	if (!isBinned(mark)) {
		if (mark.x !== void 0) fail(`${path}.x`, "a rect mark takes x and y only to bin them");
		if (mark.y !== void 0) fail(`${path}.y`, "a rect mark takes x and y only to bin them");
		if (mark.x2 === void 0) fail(`${path}.x2`, "a rect mark needs x2");
		if (mark.y2 === void 0) fail(`${path}.y2`, "a rect mark needs y2");
	} else {
		if (mark.x === void 0) fail(`${path}.x`, "a binned rect mark needs x");
		for (const name of [
			"x1",
			"x2",
			"y1",
			"y2"
		]) if (mark[name] !== void 0) fail(`${path}.${name}`, `a binned rect mark computes ${name}`);
	}
	if (mark.inset !== void 0 && !(Number.isFinite(mark.inset) && mark.inset >= 0)) fail(`${path}.inset`, "must be zero or more");
	const transform = mark.transform;
	if (transform === void 0) return;
	const type = transform.type;
	if (type !== "bin") fail(`${path}.transform.type`, `a rect mark cannot take a ${String(type)} transform`);
	const reduce = transform.reduce ?? "count";
	if (!isReducer(reduce)) fail(`${path}.transform.reduce`, `unknown reducer "${String(reduce)}"`);
	const { thresholds } = transform;
	if (mark.y !== void 0 && thresholds !== void 0 && !isNumber(thresholds)) fail(`${path}.transform.thresholds`, "two-dimensional bins take a count");
	if (isNumber(thresholds) && !(Number.isInteger(thresholds) && thresholds >= 1)) fail(`${path}.transform.thresholds`, "must be a whole number of at least 1");
}
/** The field splitting a rect's rows into series: z, or the colour field. */
/** The field a histogram bins separately by: z, else the fill or stroke field. */
const seriesField = (mark) => mark.z ?? fieldOf(mark.fill) ?? fieldOf(mark.stroke);
function binDescriptor(mark) {
	if (mark.transform === void 0) return mark.prebinned;
	return {
		value: mark.y === void 0 ? mark.transform.reduce ?? "count" : "count",
		xField: fieldOf(mark.x),
		yField: fieldOf(mark.y),
		series: mark.y === void 0 ? seriesField(mark) : void 0
	};
}
/**
* One row per bin. A histogram bins each series on the same thresholds and
* writes `count` (and `proportion`, of the series' rows); a two-dimensional
* histogram keeps the non-empty cells of a grid and writes `count`.
*/
function binRows(mark, rows, path) {
	const transform = mark.transform ?? { type: "bin" };
	const xs = read(rows, mark.x ?? "", `${path}.x`).map(numeric);
	if (mark.y !== void 0) {
		const ys = read(rows, mark.y, `${path}.y`).map(numeric);
		const xSpan = transform.domain ?? spanOf(xs), ySpan = spanOf(ys);
		if (xSpan === void 0 || ySpan === void 0) return {
			rows: [],
			channels: {}
		};
		const widen = (span) => span[0] < span[1] ? span : [span[0] - .5, span[1] + .5];
		const count = isNumber(transform.thresholds) ? transform.thresholds : 20;
		return {
			rows: rectBins(rows.map((_, i) => i), {
				x: (i) => xs[i] ?? NaN,
				y: (i) => ys[i] ?? NaN
			}, {
				xDomain: widen(xSpan),
				yDomain: widen(ySpan),
				xCount: count,
				yCount: count
			}).filter((cell) => cell.count > 0).map((cell) => ({
				[X1]: cell.x0,
				[X2]: cell.x1,
				[Y1]: cell.y0,
				[Y2]: cell.y1,
				count: cell.count
			})),
			channels: {
				x: X1,
				x1: X1,
				x2: X2,
				y: Y1,
				y1: Y1,
				y2: Y2
			}
		};
	}
	const reduce = isReducer(transform.reduce) ? transform.reduce : "count";
	const domain = transform.domain ?? spanOf(xs);
	if (domain === void 0) return {
		rows: [],
		channels: {}
	};
	const field = seriesField(mark);
	const carried = [
		mark.z,
		fieldOf(mark.fill),
		fieldOf(mark.stroke)
	].filter((f) => f !== void 0);
	const groups = /* @__PURE__ */ new Map();
	rows.forEach((row, i) => {
		const key = field === void 0 ? "all" : String(row[field] ?? "");
		const group = groups.get(key);
		if (group === void 0) groups.set(key, [i]);
		else group.push(i);
	});
	const out = [];
	for (const indices of groups.values()) {
		const first = rows[indices[0] ?? 0];
		const carry = {};
		for (const name of carried) carry[name] = first?.[name] ?? null;
		const bins = bin(indices, {
			value: (i) => xs[i] ?? NaN,
			domain,
			thresholds: transform.thresholds ?? 20
		});
		for (const b of bins) {
			const proportion = indices.length === 0 ? 0 : b.count / indices.length;
			out.push({
				...carry,
				[X1]: b.x0,
				[X2]: b.x1,
				count: b.count,
				proportion
			});
		}
	}
	return {
		rows: out,
		channels: {
			x: X1,
			x1: X1,
			x2: X2,
			y2: reduce
		},
		label: reduce
	};
}
const edges = (scale, from, to, i) => {
	const end = scale.place(to[i] ?? null);
	const start = from === void 0 ? scale.baseline : scale.place(from[i] ?? null);
	return start === void 0 || end === void 0 ? void 0 : [Math.min(start, end), Math.max(start, end)];
};
function rectGraphics(mark, rows, path, index, context, channel) {
	if (rows.length === 0) return [];
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	if (x.axis.type === "band" || y.axis.type === "band") fail(path, "a rect mark needs continuous x and y axes; use bar or cell on a band axis");
	const readOf = (name) => {
		const c = channel(name);
		return c === void 0 ? void 0 : read(rows, c, `${path}.${name}`);
	};
	const x1 = readOf("x1"), x2 = readOf("x2") ?? [], y1 = readOf("y1"), y2 = readOf("y2") ?? [];
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const dims = highlightFactors(rows, mark.highlight, path);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
	const inset = mark.inset ?? 0;
	const opacity = mark.opacity ?? 1;
	const binned = binDescriptor(mark);
	const binValues = binned === void 0 ? void 0 : read(rows, binned.value, `${path}.prebinned.value`);
	const series = binned?.series;
	const groups = series === void 0 ? void 0 : read(rows, series, `${path}.prebinned.series`);
	return rows.flatMap((_, i) => {
		const across = edges(x, x1, x2, i), down = edges(y, y1, y2, i);
		if (across === void 0 || down === void 0) return [];
		const graphic = {
			kind: "rect",
			key: keys[i] ?? `${index}:${i}`,
			x: across[0] + inset,
			y: down[0],
			width: Math.max(0, across[1] - across[0] - 2 * inset),
			height: down[1] - down[0],
			fill: fills[i] ?? "currentColor",
			stroke: strokes[i] ?? "none",
			opacity: opacity * (dims[i] ?? 1),
			...withTitle(titles[i])
		};
		if (binValues === void 0) return [graphic];
		const bin = {
			x: [numeric(x1?.[i] ?? null), numeric(x2[i] ?? null)],
			y: y1 === void 0 ? void 0 : [numeric(y1[i] ?? null), numeric(y2[i] ?? null)],
			value: numeric(binValues[i] ?? null),
			series: groups?.[i] ?? (groups === void 0 ? void 0 : null)
		};
		return [{
			...graphic,
			bin
		}];
	});
}
//#endregion
export { validateRect as a, geoRows as c, validateProjection as d, seriesField as i, graticuleGraphics as l, binRows as n, fitProjection as o, rectGraphics as r, geoGraphics as s, binDescriptor as t, projectedGraphics as u };
