import { c as fieldOf, d as isConstant, k as isColumnTable, o as channelOf, p as isNumber, t as plotValueFormatter } from "./format-Cttn5eev.mjs";
import { c as geoRows, t as binDescriptor } from "./marks-rect-BRW2Ucbm.mjs";
//#region src/plot/describe.ts
/**
* Accessible projections of a plot, framework-free: a plain-language summary
* of compiled geometry for screen readers, and the data a spec plots as a
* table, so every value a chart draws can be read without seeing it.
*/
/** What each mark draws, singular and plural, for the summary. */
const NOUNS = new Map([
	["dot", ["point", "points"]],
	["line", ["line", "lines"]],
	["area", ["area", "areas"]],
	["bar", ["bar", "bars"]],
	["rect", ["bar", "bars"]],
	["cell", ["cell", "cells"]],
	["rule", ["rule", "rules"]],
	["text", ["label", "labels"]],
	["arc", ["slice", "slices"]],
	["geo", ["shape", "shapes"]],
	["voronoi", ["cell", "cells"]],
	["box", ["box", "boxes"]],
	["violin", ["violin", "violins"]],
	["density", ["curve", "curves"]]
]);
const plural = (count, [one, many]) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
/** A readable number: whole numbers grouped, others to four significant figures. */
const readable = (value) => isNumber(value) ? Number.isInteger(value) ? value.toLocaleString("en-US") : Number(value.toPrecision(4)).toLocaleString("en-US") : value;
function axisPhrase(name, axis) {
	if (axis === null) return void 0;
	const label = axis.label === "" ? name : axis.label;
	const format = axis.format === void 0 ? void 0 : plotValueFormatter(axis.format);
	if (axis.type === "band") {
		const named = axis.domain.length <= 6 ? `: ${axis.domain.map(format ?? readable).join(", ")}` : "";
		return `${label} in ${plural(axis.domain.length, ["category", "categories"])}${named}`;
	}
	const [lo = 0, hi = 0] = axis.domain;
	if (format !== void 0) return `${label} from ${format(lo)} to ${format(hi)}${axis.type === "log" ? " on a log scale" : ""}`;
	if (axis.type === "time") return `${label} from ${new Date(Number(lo)).toISOString().slice(0, 10)} to ${new Date(Number(hi)).toISOString().slice(0, 10)}`;
	return `${label} from ${readable(lo)} to ${readable(hi)}${axis.type === "log" ? " on a log scale" : ""}`;
}
/**
* Every colour the plot paints, or undefined when it cannot say (packed points paint
* from a palette per point, so every colour counts as drawn).
*/
function paintedColours(geometry) {
	const colours = /* @__PURE__ */ new Set();
	for (const facet of geometry.facets) for (const mark of facet.marks) for (const g of mark.graphics) {
		if (g.kind === "points") return void 0;
		if (g.kind !== "line") colours.add(g.fill);
		if (g.kind !== "text") colours.add(g.stroke);
	}
	return colours;
}
function legendPhrase(legend, painted) {
	const label = legend.label === "" ? "colour" : legend.label;
	if (legend.kind === "continuous") return `colour shows ${label} from ${readable(legend.domain[0])} to ${readable(legend.domain[1])}`;
	const shown = legend.kind === "symbol" ? "symbol" : "colour";
	const names = legend.entries.map((e) => e.label);
	const drawn = legend.kind === "categorical" && painted !== void 0 ? legend.entries.filter((e) => painted.has(e.color)).map((e) => e.label) : names;
	if (drawn.length > 0 && drawn.length < names.length) {
		const listed = drawn.length <= 6 ? `: ${drawn.join(", ")}` : "";
		return `${shown} shows ${label} (${drawn.length} of ${plural(names.length, ["group", "groups"])} drawn${listed})`;
	}
	const listed = names.length <= 6 ? `: ${names.join(", ")}` : "";
	return `${shown} shows ${label} (${plural(names.length, ["group", "groups"])}${listed})`;
}
/** Whether a graphic of `kind` is one of what `mark` draws, rather than a part of one. */
const countsAsOne = (mark, kind) => mark === "box" ? kind === "rect" : mark === "violin" ? kind === "path" : true;
/**
* A plain-language summary of a compiled plot: what it draws and how many,
* what each axis covers, and what colour shows. Meant for an SVG's desc or an
* aria-describedby target.
*/
function describePlot(geometry) {
	const [facet] = geometry.facets;
	if (facet === void 0) return "An empty chart.";
	const counts = /* @__PURE__ */ new Map();
	for (const f of geometry.facets) for (const mark of f.marks) {
		const noun = NOUNS.get(mark.mark);
		const key = noun === void 0 ? `${mark.mark} mark` : noun[1];
		const drawn = mark.graphics.reduce((sum, g) => sum + (g.kind === "points" ? g.count : countsAsOne(mark.mark, g.kind) ? 1 : 0), 0);
		counts.set(key, (counts.get(key) ?? 0) + drawn);
	}
	const drawn = [...counts].filter(([, count]) => count > 0).map(([noun, count]) => {
		return plural(count, [...NOUNS.values()].find((n) => n[1] === noun) ?? [noun, noun]);
	});
	const sentences = [];
	if (drawn.length > 0) sentences.push(`Shows ${drawn.join(", ")}${geometry.facets.length > 1 ? ` across ${geometry.facets.length} panels` : ""}.`);
	const axes = [axisPhrase("x", facet.x), axisPhrase("y", facet.y)].filter((phrase) => phrase !== void 0);
	if (facet.polar !== null) {
		const angles = facet.polar.angles.length;
		if (angles > 0) axes.push(`${plural(angles, ["direction", "directions"])} round the circle`);
		if (facet.polar.label !== "") axes.push(`radius shows ${facet.polar.label}`);
	}
	if (axes.length > 0) sentences.push(`${capitalise(axes.join("; "))}.`);
	const painted = paintedColours(geometry);
	for (const legend of geometry.legends) sentences.push(`${capitalise(legendPhrase(legend, painted))}.`);
	return sentences.join(" ");
}
const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** The channels a table reads, in the order readers expect them. */
const TABLE_CHANNELS = [
	"title",
	"path",
	"source",
	"target",
	"x",
	"x1",
	"x0",
	"x2",
	"y",
	"y1",
	"y0",
	"y2",
	"value",
	"text",
	"fill",
	"stroke",
	"symbol",
	"r"
];
/**
* A column's heading: the label of the scale its field is plotted on (`x` or `y` for
* positions, `color` for fill and stroke), when the spec gives one; else the field.
*/
function headingOf(spec, field, channel) {
	const label = (channel.startsWith("x") ? spec.x : channel.startsWith("y") ? spec.y : channel === "fill" || channel === "stroke" ? spec.color : void 0)?.label ?? "";
	return label === "" ? field : label;
}
const cell = (value) => value === null || value === void 0 ? "" : isNumber(value) ? readable(value) : String(value);
function sourceColumns(spec, mark) {
	const fields = /* @__PURE__ */ new Map();
	for (const name of TABLE_CHANNELS) {
		const field = fieldOf(channelOf(mark, name));
		if (field === void 0) continue;
		const axis = name.startsWith("x") ? "x" : name.startsWith("y") ? "y" : void 0;
		const existing = fields.get(field);
		if (existing === void 0) fields.set(field, {
			heading: headingOf(spec, field, name),
			field,
			axis
		});
		else if (existing.axis === void 0 && axis !== void 0) fields.set(field, {
			...existing,
			axis
		});
	}
	if (mark.mark === "parallel") {
		for (const field of mark.dimensions) if (!fields.has(field)) fields.set(field, {
			heading: field,
			field
		});
	}
	return [...fields.values()];
}
const rowLimit = (options) => Math.max(1, Math.floor(options.limit ?? 200));
function axisCell(spec, axis) {
	const format = spec[axis]?.format;
	return format === void 0 ? cell : plotValueFormatter(format, `${axis}.format`);
}
function sourceTable(spec, mark, columns, caption, limit) {
	const data = mark.mark === "geo" ? geoRows(mark) : mark.data ?? spec.data ?? [];
	const total = data.length;
	const valueAt = (field, row) => isColumnTable(data) ? data.columns[field]?.[row] : data[row]?.[field];
	const format = {
		x: axisCell(spec, "x"),
		y: axisCell(spec, "y")
	};
	return {
		caption,
		headers: columns.map(({ heading }) => heading),
		rows: Array.from({ length: Math.min(limit, total) }, (_, row) => columns.map(({ axis, field }) => (axis === void 0 ? cell : format[axis])(valueAt(field, row)))),
		total
	};
}
/**
* The data a spec plots, as a table: the first mark that reads fields, with a
* column for each field it reads (headed by its axis or colour label when the
* spec gives one), in a reading order (title first, then
* positions, then values and colours). At most `limit` rows (default 200);
* `total` says how many there are.
*/
function plotTable(spec, options = {}) {
	const caption = spec.title ?? "Chart data";
	for (const mark of spec.marks) {
		const columns = sourceColumns(spec, mark);
		if (columns.length > 0) return sourceTable(spec, mark, columns, caption, rowLimit(options));
	}
	return {
		caption,
		headers: [],
		rows: [],
		total: 0
	};
}
function binTable(spec, geometry, mark, descriptor, index, caption, limit) {
	const x = spec.x?.label || descriptor.xField || "X";
	const y = spec.y?.label || descriptor.yField || "Y";
	const twoDimensions = mark.y !== void 0 || mark.y1 !== void 0;
	const { series } = descriptor;
	const valueLabel = !twoDimensions ? spec.y?.label : void 0;
	const faceted = spec.facet !== void 0;
	const formatX = axisCell(spec, "x");
	const formatY = axisCell(spec, "y");
	const headers = [
		...faceted ? ["Panel"] : [],
		...series === void 0 ? [] : [series],
		`${x} start`,
		`${x} end`,
		...twoDimensions ? [`${y} start`, `${y} end`] : [],
		valueLabel && valueLabel !== descriptor.value ? valueLabel : capitalise(descriptor.value)
	];
	const rows = [];
	let total = 0;
	for (const facet of geometry.facets) {
		const layer = facet.marks.find((candidate) => candidate.index === index);
		for (const graphic of layer?.graphics ?? []) {
			if (graphic.kind !== "rect" || graphic.bin === void 0) continue;
			const bin = graphic.bin;
			if (total < limit) rows.push([
				...faceted ? [facet.label] : [],
				...series === void 0 ? [] : [cell(bin.series)],
				...bin.x.map(formatX),
				...bin.y?.map(formatY) ?? [],
				(bin.y === void 0 ? formatY : cell)(bin.value)
			]);
			total += 1;
		}
	}
	return {
		caption,
		headers,
		rows,
		total
	};
}
/** Accessible tables in layer order, using the geometry compiled from this spec for bins. */
function plotTables(spec, geometry, options = {}) {
	const limit = rowLimit(options);
	const title = spec.title ?? "Chart data";
	return spec.marks.flatMap((mark, index) => {
		const caption = `${title} (layer ${index + 1})`;
		const descriptor = mark.mark === "rect" ? binDescriptor(mark) : void 0;
		if (mark.mark === "rect" && descriptor !== void 0) return [binTable(spec, geometry, mark, descriptor, index, spec.marks.length === 1 ? spec.title ?? "Histogram bins" : `${caption} · Bins`, limit)];
		const columns = sourceColumns(spec, mark);
		if (mark.mark === "rule") {
			const axis = mark.x === void 0 ? "y" : "x";
			const channel = mark[axis];
			if (isConstant(channel)) return [{
				caption: `${caption} · Reference rule`,
				headers: [spec[axis]?.label || axis],
				rows: [[axisCell(spec, axis)(channel.value)]],
				total: 1
			}];
		}
		if (columns.length === 0) return [];
		const counts = /* @__PURE__ */ new Map();
		for (const { heading } of columns) counts.set(heading, (counts.get(heading) ?? 0) + 1);
		return [sourceTable(spec, mark, columns.map((column) => ({
			...column,
			heading: counts.get(column.heading) === 1 ? column.heading : `${column.heading} (${column.field})`
		})), spec.marks.length === 1 && !("transform" in mark) ? title : `${caption} · ${capitalise(mark.mark)} source data`, limit)];
	});
}
//#endregion
export { readable as i, plotTable as n, plotTables as r, describePlot as t };
