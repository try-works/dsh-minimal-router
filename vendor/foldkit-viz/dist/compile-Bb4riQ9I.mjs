import { g as schemes_exports } from "./schemes-BeOqQBfu.mjs";
import { band, linearTicks, sqrt } from "./math/scale.mjs";
import { line } from "./shape/line.mjs";
import { a as resolveDomain, n as axisTicks, r as chartLayout } from "./layout-C-Vjspnw.mjs";
import { colorScale, divergingScale, interpolateRgbBasis } from "./math/color.mjs";
import { boxStats, kde, movingWindow, silvermanBandwidth } from "./math/stats.mjs";
import { i as RegressionInputError, n as loess, r as polynomialRegression } from "./regression-BTY908jN.mjs";
import { arc, arcCentroid } from "./shape/arc.mjs";
import { area } from "./shape/area.mjs";
import { stack } from "./shape/stack.mjs";
import { SYMBOLS_FILL, symbolPath } from "./shape/symbol.mjs";
import { lttb, m4 } from "./math/downsample.mjs";
import { A as rowsOf, C as withTitle, E as fillRows, S as titlesOf, _ as paintOf, a as append, b as requireScale, c as fieldOf, d as isConstant, f as isFlag, g as numeric, h as keysOf, k as isColumnTable, l as highlightFactors, m as isText, n as withAxisFormat, o as channelOf, p as isNumber, r as ISO_DATE, s as fail, t as plotValueFormatter, x as spanOf, y as read } from "./format-Cttn5eev.mjs";
import { a as validateRect, c as geoRows, d as validateProjection, l as graticuleGraphics, n as binRows, o as fitProjection, r as rectGraphics, s as geoGraphics, u as projectedGraphics } from "./marks-rect-BRW2Ucbm.mjs";
import { contourLines } from "./math/contour.mjs";
import { clusterLayout, descendants, hierarchy, leaves, pack, partition, sort, sum, treeLayout, treemap } from "./hierarchy.mjs";
import { voronoiDiagram } from "./math/delaunay.mjs";
import { chord, ribbon } from "./shape/chord.mjs";
import { linkHorizontal, linkRadial } from "./shape/link.mjs";
import { t as runForceLayout } from "./simulation-C8-udOf3.mjs";
import { sankey } from "./shape/sankey.mjs";
import { i as polarScales, n as polarFrame, r as polarGraphics } from "./polar-BkjXdAdp.mjs";
//#region src/plot/marks-arc.ts
/**
* The arc mark: a pie, donut or gauge filling its panel. Slices follow the
* rows in order, each taking its share of the sweep from `start` to `end`.
*/
const DEG$1 = Math.PI / 180;
const round$2 = (n) => Math.round(n * 100) / 100;
function validateArc(mark, path) {
	if (mark.inner !== void 0 && !(mark.inner >= 0 && mark.inner < 1)) fail(`${path}.inner`, "must be in [0, 1)");
	const start = mark.start ?? 0, end = mark.end ?? start + 360;
	if (!(Number.isFinite(start) && Number.isFinite(end) && end > start)) fail(`${path}.end`, "must be after start");
	if (mark.padAngle !== void 0 && !(mark.padAngle >= 0)) fail(`${path}.padAngle`, "must be zero or more");
}
function arcGraphics(mark, rows, path, index, context) {
	const { bounds } = context;
	const values = read(rows, mark.value, `${path}.value`).map((v) => {
		const n = numeric(v);
		return Number.isFinite(n) && n > 0 ? n : 0;
	});
	const total = values.reduce((sum, v) => sum + v, 0);
	const cx = round$2(bounds.left + bounds.width / 2), cy = round$2(bounds.top + bounds.height / 2);
	const outer = Math.max(1, Math.min(bounds.width, bounds.height) / 2 - 4);
	const inner = outer * (mark.inner ?? 0);
	const start = (mark.start ?? 0) * DEG$1;
	const sweep = ((mark.end ?? (mark.start ?? 0) + 360) - (mark.start ?? 0)) * DEG$1;
	const pad = (mark.padAngle ?? 0) * DEG$1;
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
	const opacity = mark.opacity ?? 1;
	const graphics = [];
	let at = start;
	values.forEach((value, i) => {
		const angle = total > 0 ? value / total * sweep : 0;
		const config = {
			innerRadius: inner,
			outerRadius: outer,
			startAngle: at,
			endAngle: at + angle,
			padAngle: pad
		};
		at += angle;
		if (angle <= 0) return;
		graphics.push({
			kind: "path",
			key: keys[i] ?? `${index}:${i}`,
			d: arc(config),
			translate: [cx, cy],
			fill: fills[i] ?? "currentColor",
			stroke: strokes[i] ?? "none",
			strokeWidth: mark.strokeWidth ?? 1,
			opacity,
			...withTitle(titles[i])
		});
		if (mark.labels === true && angle > .3) {
			const [lx, ly] = arcCentroid(config);
			graphics.push({
				kind: "text",
				key: `${keys[i] ?? `${index}:${i}`}:label`,
				x: round$2(cx + lx),
				y: round$2(cy + ly + 4),
				text: `${Math.round(value / total * 100)}%`,
				fill: "#ffffff",
				anchor: "middle",
				opacity: 1
			});
		}
	});
	const text = mark.text === void 0 ? void 0 : read(rows.slice(0, 1), mark.text, `${path}.text`)[0];
	if (text !== void 0 && text !== null) graphics.push({
		kind: "text",
		key: `${index}:centre`,
		x: cx,
		y: round$2(cy + 5),
		text: String(text),
		fill: "currentColor",
		anchor: "middle",
		opacity: 1
	});
	return graphics;
}
//#endregion
//#region src/plot/marks-density.ts
/**
* The density mark. With `x` alone it is a kernel density curve, derived as
* rows before scales are resolved so the y axis is density. With `x` and `y`
* it is contour lines of point density, computed in plot pixels after scales
* are resolved, so any axis scale works and the bandwidth means the same on
* both axes.
*/
const AT = "\0density-x";
const DENSITY = "\0density";
const SAMPLES = 128;
/** Pixels per grid cell for two-dimensional density. */
const CELL = 4;
const isOneDimensional = (mark) => mark.y === void 0;
/** The field that splits a density's rows into series: z, or the colour field. */
const seriesField = (mark) => mark.z ?? fieldOf(mark.fill) ?? fieldOf(mark.stroke);
function seriesOf$1(rows, field) {
	if (field === void 0) return [["all", rows]];
	const groups = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const key = String(row[field] ?? "");
		const group = groups.get(key);
		if (group === void 0) groups.set(key, [row]);
		else group.push(row);
	}
	return [...groups];
}
function validateDensity(mark, path) {
	if (mark.bandwidth !== void 0 && !(Number.isFinite(mark.bandwidth) && mark.bandwidth > 0)) fail(`${path}.bandwidth`, "must be positive");
	if (mark.thresholds === void 0) return;
	if (isOneDimensional(mark)) fail(`${path}.thresholds`, "a one-dimensional density takes no thresholds");
	if (!(Number.isInteger(mark.thresholds) && mark.thresholds >= 1)) fail(`${path}.thresholds`, "must be a whole number of at least 1");
}
/**
* A one-dimensional density as rows of x and density, 128 per series, across
* the series' extent padded by three bandwidths. Each row carries its
* series' z and colour fields, so colour and series still resolve.
*/
function densityRows(mark, rows, path) {
	const field = seriesField(mark);
	const carried = [
		mark.z,
		fieldOf(mark.fill),
		fieldOf(mark.stroke)
	].filter((f) => f !== void 0);
	const xs = read(rows, mark.x, `${path}.x`);
	const indexOf = new Map(rows.map((row, i) => [row, i]));
	const out = [];
	for (const [, series] of seriesOf$1(rows, field)) {
		const values = series.map((row) => numeric(xs[indexOf.get(row) ?? -1] ?? null)).filter(Number.isFinite);
		const span = spanOf(values);
		if (span === void 0) continue;
		const estimated = silvermanBandwidth(values);
		const fallback = (span[1] - span[0]) / 10 || 1;
		const bandwidth = mark.bandwidth ?? (estimated > 0 ? estimated : fallback);
		const lo = span[0] - 3 * bandwidth, hi = span[1] + 3 * bandwidth;
		const at = Array.from({ length: SAMPLES }, (_, i) => lo + (hi - lo) * i / (SAMPLES - 1));
		const first = series[0];
		const carry = {};
		for (const name of carried) carry[name] = first?.[name] ?? null;
		for (const point of kde(values, at, bandwidth)) out.push({
			...carry,
			[AT]: point.value,
			[DENSITY]: point.density
		});
	}
	return {
		rows: out,
		x: AT,
		y: DENSITY
	};
}
const round$1 = (n) => Math.round(n * 100) / 100;
function curveGraphics(mark, rows, path, context) {
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	const graphics = [];
	for (const [key, series] of seriesOf$1(rows, seriesField(mark))) {
		const points = series.flatMap((row) => {
			const px = x.place(row[AT] ?? null), py = y.place(row[DENSITY] ?? null);
			return px === void 0 || py === void 0 ? [] : [[px, py]];
		});
		const head = series.slice(0, 1);
		const fill = paintOf(head, mark.fill, `${path}.fill`, context, "currentColor")[0] ?? "currentColor";
		const stroke = mark.stroke === void 0 ? fill : paintOf(head, mark.stroke, `${path}.stroke`, context, fill)[0] ?? fill;
		const title = titlesOf(head, mark.title, `${path}.title`)[0];
		const filled = area(points, y.baseline);
		if (filled !== null) graphics.push({
			kind: "path",
			key: `${key}:area`,
			d: filled,
			fill,
			stroke: "none",
			strokeWidth: 0,
			opacity: mark.opacity ?? .3,
			...withTitle(title)
		});
		const outline = line(points) ?? "";
		if (outline !== "") graphics.push({
			kind: "path",
			key,
			d: outline,
			fill: "none",
			stroke,
			strokeWidth: mark.strokeWidth ?? 1.5,
			opacity: 1,
			...withTitle(title)
		});
	}
	return graphics;
}
function contourGraphics(mark, rows, path, context) {
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	if (x.axis.type === "band" || y.axis.type === "band") fail(path, "a two-dimensional density needs continuous x and y axes");
	const { bounds } = context;
	const columns = Math.ceil(bounds.width / CELL) + 1, lines = Math.ceil(bounds.height / CELL) + 1;
	const bandwidth = mark.bandwidth ?? 20;
	const reach = Math.ceil(bandwidth / CELL);
	const levels = mark.thresholds ?? 8;
	const xs = read(rows, mark.x, `${path}.x`), ys = read(rows, mark.y ?? "", `${path}.y`);
	const indexOf = new Map(rows.map((row, i) => [row, i]));
	const graphics = [];
	for (const [key, series] of seriesOf$1(rows, seriesField(mark))) {
		const grid = new Float64Array(columns * lines);
		for (const row of series) {
			const i = indexOf.get(row) ?? -1;
			const px = x.place(xs[i] ?? null), py = y.place(ys[i] ?? null);
			if (px === void 0 || py === void 0) continue;
			const gx = (px - bounds.left) / CELL, gy = (py - bounds.top) / CELL;
			const c0 = Math.max(0, Math.floor(gx - reach)), c1 = Math.min(columns - 1, Math.ceil(gx + reach));
			const l0 = Math.max(0, Math.floor(gy - reach)), l1 = Math.min(lines - 1, Math.ceil(gy + reach));
			for (let l = l0; l <= l1; l += 1) for (let c = c0; c <= c1; c += 1) {
				const dx = (c - gx) * CELL / bandwidth, dy = (l - gy) * CELL / bandwidth;
				const d2 = dx * dx + dy * dy;
				if (d2 < 1) grid[l * columns + c] = (grid[l * columns + c] ?? 0) + (1 - d2) * (1 - d2);
			}
		}
		let peak = 0;
		for (const value of grid) if (value > peak) peak = value;
		if (!(peak > 0)) continue;
		const head = series.slice(0, 1);
		const stroke = paintOf(head, mark.stroke ?? mark.fill, `${path}.stroke`, context, "currentColor")[0] ?? "currentColor";
		const title = titlesOf(head, mark.title, `${path}.title`)[0];
		for (let k = 1; k <= levels; k += 1) {
			const d = contourLines(grid, columns, lines, peak * k / (levels + 1)).map(([a, b]) => `M${round$1(bounds.left + a[0] * CELL)},${round$1(bounds.top + a[1] * CELL)}L${round$1(bounds.left + b[0] * CELL)},${round$1(bounds.top + b[1] * CELL)}`).join("");
			if (d === "") continue;
			graphics.push({
				kind: "path",
				key: `${key}:${k}`,
				d,
				fill: "none",
				stroke,
				strokeWidth: mark.strokeWidth ?? 1,
				opacity: round$1((mark.opacity ?? 1) * (.35 + .65 * k / levels)),
				...withTitle(title)
			});
		}
	}
	return graphics;
}
const densityGraphics = (mark, rows, path, context) => isOneDimensional(mark) ? curveGraphics(mark, rows, path, context) : contourGraphics(mark, rows, path, context);
//#endregion
//#region src/plot/marks-panel.ts
/**
* A hierarchy from rows whose `path` names each leaf, such as "Cloud/AWS".
* Without a `value`, each leaf counts once. Sorted largest first unless
* `ordered`, which keeps the rows' order, as trees read best.
*/
function treeOf(mark, rows, path, ordered = false) {
	const separator = mark.separator ?? "/";
	const paths = read(rows, mark.path, `${path}.path`);
	const values = mark.value === void 0 ? rows.map(() => 1) : read(rows, mark.value, `${path}.value`).map(numeric);
	const root = {
		name: "",
		id: "",
		value: 0,
		children: []
	};
	rows.forEach((row, i) => {
		const raw = paths[i];
		const value = values[i] ?? NaN;
		if (raw === null || raw === void 0 || !Number.isFinite(value) || value <= 0) return;
		let node = root;
		const parts = String(raw).split(separator).filter((part) => part !== "");
		parts.forEach((part, depth) => {
			const id = parts.slice(0, depth + 1).join(separator);
			let child = node.children.find((c) => c.name === part);
			if (child === void 0) {
				child = {
					name: part,
					id,
					value: 0,
					children: []
				};
				node.children.push(child);
			}
			node = child;
		});
		node.value += value;
		node.row = row;
	});
	const tree = sum(hierarchy(root, (d) => d.children.length === 0 ? void 0 : d.children), (d) => d.children.length === 0 ? d.value : 0);
	return ordered ? tree : sort(tree, (a, b) => b.value - a.value);
}
/** The first row under a node, so a branch takes the colour of its leading leaf. */
const firstRow = (node) => node.data.row ?? leaves(node).find((leaf) => leaf.data.row !== void 0)?.data.row;
function nodePaint(node, mark, path, context) {
	const row = firstRow(node);
	return row === void 0 ? "currentColor" : paintOf([row], mark.fill, `${path}.fill`, context, "currentColor")[0] ?? "currentColor";
}
const LABEL = 12;
function treemapGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const padding = mark.padding ?? 2;
	if (!(Number.isFinite(padding) && padding >= 0)) fail(`${path}.padding`, "must be finite and non-negative");
	const root = treemap(treeOf(mark, rows, path), {
		width: bounds.width,
		height: bounds.height,
		paddingInner: padding
	});
	const titles = new Map(leaves(root).map((leaf) => [leaf.data.id, `${leaf.data.id}: ${leaf.value}`]));
	return leaves(root).flatMap((leaf) => {
		const x = bounds.left + leaf.x0, y = bounds.top + leaf.y0;
		const width = leaf.x1 - leaf.x0, height = leaf.y1 - leaf.y0;
		return [{
			kind: "rect",
			key: leaf.data.id,
			x,
			y,
			width,
			height,
			fill: nodePaint(leaf, mark, path, context),
			stroke: "none",
			opacity: mark.opacity ?? .9,
			...withTitle(titles.get(leaf.data.id))
		}, ...(mark.labels ?? true) && width > 44 && height > LABEL + 8 ? [{
			kind: "text",
			key: `${leaf.data.id}:label`,
			x: x + 4,
			y: y + LABEL + 2,
			text: leaf.data.name,
			fill: "white",
			anchor: "start",
			opacity: .95
		}] : []];
	});
}
function sunburstGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const radius = Math.min(bounds.width, bounds.height) / 2;
	const centre = [bounds.left + bounds.width / 2, bounds.top + bounds.height / 2];
	return descendants(partition(treeOf(mark, rows, path), {
		width: 2 * Math.PI,
		height: radius
	})).filter((node) => node.depth > 0).flatMap((node) => {
		const config = {
			innerRadius: node.y0,
			outerRadius: node.y1 - 1,
			startAngle: node.x0,
			endAngle: node.x1,
			padAngle: .004
		};
		const slice = {
			kind: "path",
			key: node.data.id,
			d: arc(config),
			translate: centre,
			fill: nodePaint(node, mark, path, context),
			stroke: "none",
			strokeWidth: 0,
			opacity: (mark.opacity ?? 1) * (node.depth === 1 ? .95 : .7),
			title: `${node.data.id}: ${node.value}`
		};
		const span = (node.x1 - node.x0) * ((node.y0 + node.y1) / 2);
		if (!(mark.labels ?? true) || span < 36 || node.y1 - node.y0 < LABEL + 4) return [slice];
		const [cx, cy] = arcCentroid(config);
		return [slice, {
			kind: "text",
			key: `${node.data.id}:label`,
			x: centre[0] + cx,
			y: centre[1] + cy + 4,
			text: node.data.name,
			fill: "white",
			anchor: "middle",
			opacity: .95
		}];
	});
}
function sankeyGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const sources = read(rows, mark.source, `${path}.source`), targets = read(rows, mark.target, `${path}.target`);
	const values = read(rows, mark.value, `${path}.value`).map(numeric);
	const links = rows.flatMap((_, i) => {
		const source = sources[i], target = targets[i], value = values[i] ?? NaN;
		return source === null || source === void 0 || target === null || target === void 0 || !(value > 0) ? [] : [{
			source: String(source),
			target: String(target),
			value
		}];
	});
	const ids = [];
	for (const link of links) for (const id of [link.source, link.target]) if (!ids.includes(id)) ids.push(id);
	const layout = sankey(ids.map((id) => ({ id })), links, {
		width: bounds.width,
		height: bounds.height,
		nodeWidth: mark.nodeWidth ?? 14,
		nodePadding: mark.nodePadding ?? 12
	});
	const paint = (id) => context.color?.paint(id) ?? "currentColor";
	const placed = new Map(layout.nodes.map((node) => [node.id, node]));
	const nodes = ids.flatMap((id) => {
		const node = placed.get(id);
		if (node === void 0) return [];
		const x = bounds.left + node.x0, y = bounds.top + node.y0;
		const rect = {
			kind: "rect",
			key: `node:${id}`,
			x,
			y,
			width: node.x1 - node.x0,
			height: node.y1 - node.y0,
			fill: paint(id),
			stroke: "none",
			opacity: 1,
			title: `${id}: ${node.value}`
		};
		const last = node.column === node.maxColumn;
		return [rect, ...mark.labels ?? true ? [{
			kind: "text",
			key: `node:${id}:label`,
			x: last ? x - 6 : bounds.left + node.x1 + 6,
			y: y + (node.y1 - node.y0) / 2 + 4,
			text: id,
			fill: "currentColor",
			anchor: last ? "end" : "start",
			opacity: 1
		}] : []];
	});
	return [
		...layout.links.map((link, i) => ({
			kind: "path",
			key: `link:${i}`,
			d: link.pathD,
			translate: [bounds.left, bounds.top],
			fill: paint(link.sourceId),
			stroke: "none",
			strokeWidth: 0,
			opacity: mark.opacity ?? .35,
			title: `${link.sourceId} → ${link.targetId}: ${link.value}`
		})),
		...nodes.filter((g) => g.kind === "rect"),
		...nodes.filter((g) => g.kind === "text")
	];
}
const HEADER = 18;
/** Tick text; four-digit values such as years stay ungrouped. */
const label = (value) => value.toLocaleString("en-US", {
	maximumFractionDigits: 2,
	useGrouping: Math.abs(value) >= 1e4
});
function parallelGraphics(mark, rows, path, index, context) {
	const { bounds } = context;
	if (!Array.isArray(mark.dimensions) || mark.dimensions.length === 0) fail(`${path}.dimensions`, "a parallel mark needs at least one field");
	const top = bounds.top + HEADER, bottom = bounds.bottom;
	const axes = mark.dimensions.map((field, d) => {
		const values = read(rows, field, `${path}.dimensions[${d}]`);
		if (!values.every((v) => v === null || Number.isFinite(numeric(v)))) fail(`${path}.dimensions[${d}]`, `field "${field}" must hold numbers`);
		const numbers = values.map(numeric);
		const [lo, hi] = spanOf(numbers.filter(Number.isFinite)) ?? [0, 0];
		const x = mark.dimensions.length === 1 ? bounds.left + bounds.width / 2 : bounds.left + bounds.width * d / (mark.dimensions.length - 1);
		const project = (v) => hi === lo ? (top + bottom) / 2 : bottom - (v - lo) / (hi - lo) * (bottom - top);
		return {
			field,
			x,
			numbers,
			lo,
			hi,
			project
		};
	});
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const keys = keysOf(rows, mark, index);
	const polylines = rows.flatMap((_, i) => {
		const d = line(axes.map((a) => [a.x, a.project(a.numbers[i] ?? NaN)]), { defined: (p) => p.every(Number.isFinite) }) ?? "";
		return d === "" ? [] : [{
			kind: "path",
			key: keys[i] ?? `${index}:${i}`,
			d,
			fill: "none",
			stroke: strokes[i] ?? "currentColor",
			strokeWidth: mark.strokeWidth ?? 1.5,
			opacity: mark.opacity ?? .8,
			...withTitle(titles[i])
		}];
	});
	return [...axes.flatMap((a) => {
		const anchor = a.x >= bounds.right - 1 ? "end" : "start";
		const ticks = a.hi > a.lo ? linearTicks([a.lo, a.hi], 4) : [a.lo];
		return [
			{
				kind: "line",
				key: `axis:${a.field}`,
				x1: a.x,
				x2: a.x,
				y1: top,
				y2: bottom,
				stroke: "currentColor",
				strokeWidth: 1,
				opacity: .45
			},
			{
				kind: "text",
				key: `axis:${a.field}:label`,
				x: a.x,
				y: bounds.top + 11,
				text: a.field,
				fill: "currentColor",
				anchor: a.x <= bounds.left + 1 ? "start" : anchor === "end" ? "end" : "middle",
				opacity: 1
			},
			...ticks.map((t) => ({
				kind: "text",
				key: `axis:${a.field}:${t}`,
				x: a.x + (anchor === "end" ? -4 : 4),
				y: a.project(t) + 4,
				text: label(t),
				fill: "currentColor",
				anchor,
				opacity: .6
			}))
		];
	}), ...polylines];
}
//#endregion
//#region src/plot/marks-network.ts
/**
* Networks and trees that fill their panel. Each runs its layout at compile
* time, so the output is static geometry: trees, circle packing, chords, arc
* diagrams and force-directed graphs.
*/
const DEG = Math.PI / 180;
const round = (n) => Math.round(n * 100) / 100;
const LABEL_SIZE = 11;
/** A label's rough width, for leaving room beside a tree. */
const textWidth = (text) => text.length * 6.2;
/** The paint for a node: its first row's fill, as treemap and sunburst do. */
function nodeFill(node, fill, path, context) {
	const row = firstRow(node);
	return row === void 0 ? "currentColor" : paintOf([row], fill, `${path}.fill`, context, "currentColor")[0] ?? "currentColor";
}
/**
* The real root: a single top-level node rather than the empty root above it,
* rebuilt so its depth starts at zero, as layouts expect.
*/
function rootOf(tree) {
	const only = tree.children?.length === 1 ? tree.children[0] : void 0;
	if (only === void 0) return tree;
	return sum(hierarchy(only.data, (d) => d.children.length === 0 ? void 0 : d.children), (d) => d.children.length === 0 ? d.value : 0);
}
function treeGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const root = rootOf(treeOf(mark, rows, path, true));
	const all = descendants(root);
	const labels = mark.labels ?? true;
	const linkColour = paintOf([{}], mark.stroke, `${path}.stroke`, context, "currentColor")[0] ?? "currentColor";
	const graphics = [];
	const node = (id, x, y, n, title) => graphics.push({
		kind: "circle",
		key: id,
		cx: round(x),
		cy: round(y),
		r: 3.5,
		fill: n.children === void 0 ? nodeFill(n, mark.fill, path, context) : "currentColor",
		stroke: "none",
		strokeWidth: 0,
		opacity: 1,
		title
	});
	if (mark.radial === true) {
		const longest = spanOf(all.filter((n) => n.children === void 0).map((n) => textWidth(n.data.name)))?.[1] ?? 0;
		const radius = Math.max(10, Math.min(bounds.width, bounds.height) / 2 - (labels ? longest + 8 : 8));
		const laid = clusterOrTree(mark, root, 2 * Math.PI, radius, path);
		const cx = bounds.left + bounds.width / 2, cy = bounds.top + bounds.height / 2;
		const at = (angle, r) => [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
		for (const n of laid) if (n.parent !== null) graphics.push({
			kind: "path",
			key: `${n.data.id}:link`,
			d: linkRadial({
				angle: n.parent.x,
				radius: n.parent.y
			}, {
				angle: n.x,
				radius: n.y
			}),
			translate: [round(cx), round(cy)],
			fill: "none",
			stroke: linkColour,
			strokeWidth: 1,
			opacity: .4
		});
		for (const n of laid) {
			const [x, y] = at(n.x, n.y);
			node(n.data.id, x, y, n.source, n.data.id);
			if (!labels || n.source.children !== void 0) continue;
			const right = Math.sin(n.x) >= 0;
			const [lx, ly] = at(n.x, n.y + 6);
			graphics.push({
				kind: "text",
				key: `${n.data.id}:label`,
				x: round(lx),
				y: round(ly + 4),
				text: n.data.name,
				fill: "currentColor",
				anchor: right ? "start" : "end",
				opacity: .9
			});
		}
		return graphics;
	}
	const widest = spanOf(all.filter((n) => n.children === void 0).map((n) => textWidth(n.data.name)))?.[1] ?? 0;
	const rootLabel = textWidth(root.data.name);
	const left = bounds.left + (labels ? rootLabel + 8 : 6);
	const across = Math.max(10, bounds.right - (labels ? widest + 10 : 6) - left);
	const laid = clusterOrTree(mark, root, bounds.height - 12, across, path);
	const at = (n) => [left + n.y, bounds.top + 6 + n.x];
	for (const n of laid) if (n.parent !== null) {
		const [px, py] = at(n.parent), [x, y] = at(n);
		graphics.push({
			kind: "path",
			key: `${n.data.id}:link`,
			d: linkHorizontal({
				x: px,
				y: py
			}, {
				x,
				y
			}),
			fill: "none",
			stroke: linkColour,
			strokeWidth: 1,
			opacity: .4
		});
	}
	for (const n of laid) {
		const [x, y] = at(n);
		node(n.data.id, x, y, n.source, n.data.id);
		if (!labels) continue;
		const leaf = n.source.children === void 0;
		graphics.push({
			kind: "text",
			key: `${n.data.id}:label`,
			x: round(x + (leaf ? 7 : -7)),
			y: round(y + 4),
			text: n.data.name,
			fill: "currentColor",
			anchor: leaf ? "start" : "end",
			opacity: .9
		});
	}
	return graphics;
}
function clusterOrTree(mark, root, breadth, depth, path) {
	const layout = mark.layout ?? "tidy";
	if (layout !== "tidy" && layout !== "cluster") fail(`${path}.layout`, `unknown layout "${String(layout)}"; expected tidy or cluster`);
	const nodes = layout === "cluster" ? clusterLayout(root, {
		width: breadth,
		height: depth
	}) : treeLayout(root, {
		width: breadth,
		height: depth
	});
	const sources = descendants(root);
	const byData = new Map(sources.map((n) => [n.data, n]));
	const laid = /* @__PURE__ */ new Map();
	for (const n of nodes) {
		const parent = n.parent === null ? null : laid.get(n.parent.data) ?? null;
		const source = byData.get(n.data);
		if (source === void 0) continue;
		laid.set(n.data, {
			data: n.data,
			depth: n.depth,
			x: n.x,
			y: n.y,
			parent,
			source
		});
	}
	return [...laid.values()];
}
function packGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const size = Math.min(bounds.width, bounds.height);
	const packed = pack(treeOf(mark, rows, path), {
		width: size,
		height: size,
		padding: mark.padding ?? 3
	});
	const ox = bounds.left + (bounds.width - size) / 2, oy = bounds.top + (bounds.height - size) / 2;
	const hierarchyNodes = descendants(treeOf(mark, rows, path));
	const byId = new Map(hierarchyNodes.map((n) => [n.data.id, n]));
	const graphics = [];
	const walk = (n) => {
		const source = byId.get(n.data.id);
		if (n.depth > 0 && source !== void 0) {
			const leaf = n.children === void 0 || n.children.length === 0;
			graphics.push({
				kind: "circle",
				key: n.data.id,
				cx: round(ox + n.x),
				cy: round(oy + n.y),
				r: round(n.r),
				fill: nodeFill(source, mark.fill, path, context),
				stroke: "none",
				strokeWidth: 0,
				opacity: (mark.opacity ?? 1) * (leaf ? .85 : .2),
				title: `${n.data.id}: ${n.value}`
			});
			if ((mark.labels ?? true) && leaf && n.r > textWidth(n.data.name) / 2 + 2) graphics.push({
				kind: "text",
				key: `${n.data.id}:label`,
				x: round(ox + n.x),
				y: round(oy + n.y + 4),
				text: n.data.name,
				fill: "white",
				anchor: "middle",
				opacity: .95
			});
		}
		for (const child of n.children ?? []) walk(child);
	};
	walk(packed);
	return graphics;
}
/** Named nodes in order of first appearance, and each row as [source, target, value]. */
function flowsOf(rows, mark, path) {
	const sources = read(rows, mark.source, `${path}.source`), targets = read(rows, mark.target, `${path}.target`);
	const values = "value" in mark && mark.value !== void 0 ? read(rows, mark.value, `${path}.value`).map(numeric) : rows.map(() => 1);
	const names = [];
	const indexOf = (v) => {
		const name = String(v);
		const at = names.indexOf(name);
		if (at >= 0) return at;
		names.push(name);
		return names.length - 1;
	};
	return {
		names,
		links: rows.flatMap((_, i) => {
			const s = sources[i], t = targets[i], v = values[i] ?? NaN;
			if (s === null || s === void 0 || t === null || t === void 0) return [];
			return [[
				indexOf(s),
				indexOf(t),
				Number.isFinite(v) ? v : 0
			]];
		})
	};
}
/** A node's colour, categorical by name, as sankey nodes take. */
const nameColour = (name, context) => context.color?.paint(name) ?? "currentColor";
function chordGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const { names, links } = flowsOf(rows, mark, path);
	const matrix = names.map(() => names.map(() => 0));
	for (const [s, t, v] of links) {
		const row = matrix[s];
		if (row !== void 0) row[t] = (row[t] ?? 0) + v;
	}
	const labels = mark.labels ?? true;
	const outer = Math.max(10, Math.min(bounds.width, bounds.height) / 2 - (labels ? 28 : 4));
	const inner = outer - 12;
	const layout = chord(matrix, { padAngle: (mark.padAngle ?? 2) * DEG });
	const cx = round(bounds.left + bounds.width / 2), cy = round(bounds.top + bounds.height / 2);
	const graphics = [];
	for (const c of layout.chords) {
		const name = names[c.source.index] ?? "";
		graphics.push({
			kind: "path",
			key: `${name}->${names[c.target.index] ?? ""}`,
			d: ribbon(c.source, c.target, { radius: inner - 1 }),
			translate: [cx, cy],
			fill: nameColour(name, context),
			stroke: "none",
			strokeWidth: 0,
			opacity: (mark.opacity ?? 1) * .6,
			title: `${name} and ${names[c.target.index] ?? ""}: ${round(c.source.value)}`
		});
	}
	for (const g of layout.groups) {
		const name = names[g.index] ?? "";
		graphics.push({
			kind: "path",
			key: name,
			d: arc({
				innerRadius: inner,
				outerRadius: outer,
				startAngle: g.startAngle,
				endAngle: g.endAngle
			}),
			translate: [cx, cy],
			fill: nameColour(name, context),
			stroke: "none",
			strokeWidth: 0,
			opacity: mark.opacity ?? 1,
			title: `${name}: ${round(g.value)}`
		});
		if (!labels || g.endAngle - g.startAngle < .12) continue;
		const middle = (g.startAngle + g.endAngle) / 2;
		const r = outer + 8;
		const sin = Math.sin(middle);
		graphics.push({
			kind: "text",
			key: `${name}:label`,
			x: round(cx + r * sin),
			y: round(cy - r * Math.cos(middle) + 4),
			text: name,
			fill: "currentColor",
			anchor: sin > .2 ? "start" : sin < -.2 ? "end" : "middle",
			opacity: .9
		});
	}
	return graphics;
}
function arcDiagramGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const { names, links } = flowsOf(rows, mark, path);
	const labels = mark.labels ?? true;
	const baseline = bounds.bottom - (labels ? LABEL_SIZE + 10 : 6);
	const step = names.length > 1 ? (bounds.width - 24) / (names.length - 1) : 0;
	const xOf = (i) => bounds.left + 12 + i * step;
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
	const most = Math.max(spanOf(links.map(([, , v]) => v))?.[1] ?? 1, 1e-9);
	const graphics = links.map(([s, t, v], i) => {
		const x1 = xOf(Math.min(s, t)), x2 = xOf(Math.max(s, t));
		const r = (x2 - x1) / 2;
		return {
			kind: "path",
			key: `${names[s] ?? ""}->${names[t] ?? ""}`,
			d: `M${round(x1)},${round(baseline)}A${round(r)},${round(r)} 0 0,1 ${round(x2)},${round(baseline)}`,
			fill: "none",
			stroke: strokes[i] ?? "currentColor",
			strokeWidth: round(1 + 3 * v / most),
			opacity: (mark.opacity ?? 1) * .5,
			...withTitle(titles[i] ?? `${names[s] ?? ""} – ${names[t] ?? ""}`)
		};
	});
	const fill = mark.fill === void 0 ? void 0 : paintOf([{}], mark.fill, `${path}.fill`, context, "currentColor")[0];
	names.forEach((name, i) => {
		graphics.push({
			kind: "circle",
			key: name,
			cx: round(xOf(i)),
			cy: round(baseline),
			r: 4,
			fill: fill ?? "currentColor",
			stroke: "none",
			strokeWidth: 0,
			opacity: 1,
			title: name
		});
		if (labels) graphics.push({
			kind: "text",
			key: `${name}:label`,
			x: round(xOf(i)),
			y: round(baseline + LABEL_SIZE + 6),
			text: name,
			fill: "currentColor",
			anchor: "middle",
			opacity: .9
		});
	});
	return graphics;
}
function forceGraphics(mark, rows, path, context) {
	const { bounds } = context;
	const { names, links } = flowsOf(rows, mark, path);
	const iterations = mark.iterations ?? 300;
	if (!(Number.isInteger(iterations) && iterations >= 1 && iterations <= 5e3)) fail(`${path}.iterations`, "must be a whole number from 1 to 5000");
	const layout = runForceLayout({
		nodes: names.map((id) => ({ id })),
		links: links.map(([s, t]) => ({
			source: names[s] ?? "",
			target: names[t] ?? ""
		})),
		width: bounds.width,
		height: bounds.height,
		strength: mark.strength ?? -120,
		linkDistance: mark.distance ?? 60,
		collideRadius: 20,
		iterations
	});
	const position = new Map(layout.nodes.map((n) => [n.id, n]));
	const clampX = (x) => Math.min(bounds.right - 8, Math.max(bounds.left + 8, bounds.left + x));
	const clampY = (y) => Math.min(bounds.bottom - 8, Math.max(bounds.top + 8, bounds.top + y));
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
	const graphics = layout.links.flatMap((l, i) => [{
		kind: "line",
		key: `${l.sourceId}->${l.targetId}`,
		x1: round(clampX(l.x1)),
		y1: round(clampY(l.y1)),
		x2: round(clampX(l.x2)),
		y2: round(clampY(l.y2)),
		stroke: strokes[i] ?? "currentColor",
		strokeWidth: mark.strokeWidth ?? 1,
		opacity: .35
	}]);
	const fill = mark.fill === void 0 ? void 0 : paintOf([{}], mark.fill, `${path}.fill`, context, "currentColor")[0];
	for (const name of names) {
		const n = position.get(name);
		if (n === void 0) continue;
		const x = round(clampX(n.x)), y = round(clampY(n.y));
		graphics.push({
			kind: "circle",
			key: name,
			cx: x,
			cy: y,
			r: 6,
			fill: fill ?? "currentColor",
			stroke: "none",
			strokeWidth: 0,
			opacity: 1,
			...withTitle(name)
		});
		if (mark.labels ?? true) graphics.push({
			kind: "text",
			key: `${name}:label`,
			x,
			y: round(y - 10),
			text: name,
			fill: "currentColor",
			anchor: "middle",
			opacity: .85
		});
	}
	return graphics;
}
/** Each point's Voronoi cell on the x and y axes, clipped to the plot area. */
function voronoiGraphics(mark, rows, path, index, context) {
	const x = context.x ?? fail(`${path}.x`, "no scale could be resolved for this axis");
	const y = context.y ?? fail(`${path}.y`, "no scale could be resolved for this axis");
	const xs = read(rows, mark.x, `${path}.x`), ys = read(rows, mark.y, `${path}.y`);
	const placed = rows.flatMap((_, i) => {
		const px = x.place(xs[i] ?? null), py = y.place(ys[i] ?? null);
		return px === void 0 || py === void 0 ? [] : [[i, [px, py]]];
	});
	if (placed.length < 2) return [];
	const { bounds } = context;
	const cells = voronoiDiagram(placed.map(([, point]) => point), [
		bounds.left,
		bounds.top,
		bounds.right,
		bounds.bottom
	]);
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "none");
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, mark.fill === void 0 ? "currentColor" : "white");
	return placed.flatMap(([i], k) => {
		const cell = cells[k];
		if (cell === null || cell === void 0 || cell.length < 3) return [];
		const d = `M${cell.map(([px, py]) => `${round(px)},${round(py)}`).join("L")}Z`;
		return [{
			kind: "path",
			key: keys[i] ?? `${index}:${i}`,
			d,
			fill: fills[i] ?? "none",
			stroke: strokes[i] ?? "currentColor",
			strokeWidth: mark.strokeWidth ?? 1,
			opacity: mark.opacity ?? 1,
			...withTitle(titles[i])
		}];
	});
}
//#endregion
//#region src/plot/marks-statistical.ts
function orientation(context, path, name) {
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	const vertical = x.axis.type === "band";
	if (vertical === (y.axis.type === "band")) fail(path, `a ${name} mark needs exactly one band axis`);
	return vertical ? {
		vertical,
		category: x,
		value: y
	} : {
		vertical,
		category: y,
		value: x
	};
}
function groupsOf(mark, rows, path, vertical) {
	const categories = read(rows, vertical ? mark.x : mark.y, `${path}.${vertical ? "x" : "y"}`);
	const values = read(rows, vertical ? mark.y : mark.x, `${path}.${vertical ? "y" : "x"}`).map(numeric);
	const groups = /* @__PURE__ */ new Map();
	rows.forEach((row, i) => {
		const category = categories[i];
		const value = values[i] ?? NaN;
		if (category === null || category === void 0 || !Number.isFinite(value)) return;
		const group = groups.get(String(category)) ?? {
			rows: [],
			values: []
		};
		group.rows.push(row);
		group.values.push(value);
		groups.set(String(category), group);
	});
	return [...groups].map(([key, group]) => ({
		key,
		rows: group.rows,
		values: [...group.values].sort((a, b) => a - b)
	}));
}
const tidy = (value) => String(Math.round(value * 1e6) / 1e6);
/** A point along the category at `offset` from its centre, and along the values at `value`. */
const at = (o, centre, offset, value) => {
	const v = o.value.place(value) ?? NaN;
	return o.vertical ? {
		x: centre + offset,
		y: v
	} : {
		x: v,
		y: centre + offset
	};
};
function boxGraphics(mark, rows, path, context) {
	const o = orientation(context, path, "box");
	const half = o.category.bandwidth * .35;
	const opacity = mark.opacity ?? 1;
	return groupsOf(mark, rows, path, o.vertical).flatMap((group) => {
		const centre = o.category.place(group.key);
		if (centre === void 0 || group.values.length === 0) return [];
		const stats = boxStats(group.values);
		const fill = paintOf(group.rows.slice(0, 1), mark.fill, `${path}.fill`, context, "currentColor")[0] ?? "currentColor";
		const stroke = paintOf(group.rows.slice(0, 1), mark.stroke, `${path}.stroke`, context, "currentColor")[0] ?? "currentColor";
		const low = at(o, centre, 0, stats.fenceLow), high = at(o, centre, 0, stats.fenceHigh);
		const q1 = at(o, centre, -half, stats.q1), q3 = at(o, centre, half, stats.q3);
		const m0 = at(o, centre, -half, stats.median), m1 = at(o, centre, half, stats.median);
		const box = {
			x: Math.min(q1.x, q3.x),
			y: Math.min(q1.y, q3.y),
			width: Math.abs(q3.x - q1.x),
			height: Math.abs(q3.y - q1.y)
		};
		const title = `${group.key}: median ${tidy(stats.median)}, quartiles ${tidy(stats.q1)}–${tidy(stats.q3)}`;
		return [
			{
				kind: "line",
				key: `${group.key}:whisker`,
				x1: low.x,
				y1: low.y,
				x2: high.x,
				y2: high.y,
				stroke,
				strokeWidth: mark.strokeWidth ?? 1,
				opacity
			},
			{
				kind: "rect",
				key: `${group.key}:box`,
				...box,
				fill,
				stroke,
				opacity: .6 * opacity,
				title
			},
			{
				kind: "line",
				key: `${group.key}:median`,
				x1: m0.x,
				y1: m0.y,
				x2: m1.x,
				y2: m1.y,
				stroke,
				strokeWidth: 2,
				opacity
			},
			...stats.outliers.map((value, i) => {
				const p = at(o, centre, 0, value);
				return {
					kind: "circle",
					key: `${group.key}:outlier:${i}`,
					cx: p.x,
					cy: p.y,
					r: 2.5,
					fill: "none",
					stroke,
					strokeWidth: 1,
					opacity,
					title: `${group.key}: ${tidy(value)}`
				};
			})
		];
	});
}
const VIOLIN_STEPS = 40;
function violinGraphics(mark, rows, path, context) {
	if (mark.bandwidth !== void 0 && !(Number.isFinite(mark.bandwidth) && mark.bandwidth > 0)) fail(`${path}.bandwidth`, "must be finite and positive");
	const o = orientation(context, path, "violin");
	const opacity = mark.opacity ?? .75;
	const densities = groupsOf(mark, rows, path, o.vertical).map((group) => {
		const lo = group.values[0] ?? 0, hi = group.values.at(-1) ?? 0;
		const thresholds = Array.from({ length: VIOLIN_STEPS + 1 }, (_, i) => lo + (hi - lo) * i / VIOLIN_STEPS);
		const h = mark.bandwidth ?? (silvermanBandwidth(group.values) || 1);
		return {
			group,
			curve: hi > lo ? kde(group.values, thresholds, h) : []
		};
	});
	const most = Math.max(Number.MIN_VALUE, ...densities.flatMap((d) => d.curve.map((p) => p.density)));
	const half = o.category.bandwidth * .45;
	return densities.flatMap(({ group, curve }) => {
		const centre = o.category.place(group.key);
		if (centre === void 0 || curve.length === 0) return [];
		const fill = paintOf(group.rows.slice(0, 1), mark.fill, `${path}.fill`, context, "currentColor")[0] ?? "currentColor";
		const stroke = paintOf(group.rows.slice(0, 1), mark.stroke, `${path}.stroke`, context, "none")[0] ?? "none";
		const right = curve.map((p) => at(o, centre, p.density / most * half, p.value));
		const left = curve.map((p) => at(o, centre, -(p.density / most) * half, p.value)).reverse();
		const d = `M${[...right, ...left].map((p) => `${tidy(p.x)},${tidy(p.y)}`).join("L")}Z`;
		const stats = boxStats(group.values);
		const m0 = at(o, centre, -half * .3, stats.median), m1 = at(o, centre, half * .3, stats.median);
		return [{
			kind: "path",
			key: `${group.key}:violin`,
			d,
			fill,
			stroke,
			strokeWidth: mark.strokeWidth ?? 1,
			opacity,
			title: `${group.key}: ${group.values.length} values, median ${tidy(stats.median)}`
		}, {
			kind: "line",
			key: `${group.key}:median`,
			x1: m0.x,
			y1: m0.y,
			x2: m1.x,
			y2: m1.y,
			stroke: "currentColor",
			strokeWidth: 2,
			opacity: 1
		}];
	});
}
function linkGraphics(mark, rows, path, index, context) {
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	const x1 = read(rows, mark.x1, `${path}.x1`), y1 = read(rows, mark.y1, `${path}.y1`);
	const x2 = mark.x2 === void 0 ? x1 : read(rows, mark.x2, `${path}.x2`);
	const y2 = mark.y2 === void 0 ? y1 : read(rows, mark.y2, `${path}.y2`);
	const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const keys = keysOf(rows, mark, index);
	const dims = highlightFactors(rows, mark.highlight, path);
	return rows.flatMap((_, i) => {
		const [ax, ay, bx, by] = [
			x.place(x1[i] ?? null),
			y.place(y1[i] ?? null),
			x.place(x2[i] ?? null),
			y.place(y2[i] ?? null)
		];
		if (ax === void 0 || ay === void 0 || bx === void 0 || by === void 0) return [];
		return [{
			kind: "line",
			key: keys[i] ?? `${index}:${i}`,
			x1: ax,
			y1: ay,
			x2: bx,
			y2: by,
			stroke: strokes[i] ?? "currentColor",
			strokeWidth: mark.strokeWidth ?? 1,
			opacity: (mark.opacity ?? 1) * (dims[i] ?? 1),
			...withTitle(titles[i])
		}];
	});
}
//#endregion
//#region src/plot/stack.ts
/**
* Stacking for bar and area marks. Rows become one per category and series,
* carrying where each piece starts and ends, before scales are resolved, so
* the value axis covers every stack.
*/
const START = "\0stack-start";
const END = "\0stack-end";
const OFFSETS = [
	"zero",
	"normalize",
	"center",
	"wiggle"
];
const ORDERS = [
	"input",
	"ascending",
	"descending",
	"insideOut"
];
const isOffset = (value) => OFFSETS.some((offset) => offset === value);
const isOrder = (value) => ORDERS.some((order) => order === value);
function settingsOf(stack, path) {
	if (isText(stack)) {
		if (!isOffset(stack)) return fail(`${path}.stack`, `unknown offset "${stack}"`);
		return {
			offset: stack,
			order: "input"
		};
	}
	const offset = stack.offset ?? "zero";
	const order = stack.order ?? "input";
	if (!isOffset(offset)) return fail(`${path}.stack.offset`, `unknown offset "${String(offset)}"`);
	if (!isOrder(order)) return fail(`${path}.stack.order`, `unknown order "${String(order)}"`);
	return {
		offset,
		order
	};
}
/** The field that splits a bar or area mark's rows into series: z, or the fill field. */
const seriesFieldOf = (mark) => mark.z ?? fieldOf(mark.fill);
function validateStacking(mark, path) {
	const settings = mark.stack === void 0 ? void 0 : settingsOf(mark.stack, path);
	if (mark.mark === "area") return;
	if (mark.stack !== void 0 && mark.group === true) fail(`${path}.group`, "a bar mark cannot both stack and group");
	if (mark.group === true && seriesFieldOf(mark) === void 0) fail(`${path}.group`, "needs a z or fill field to group by");
	if (settings !== void 0 && (settings.offset === "center" || settings.offset === "wiggle")) fail(`${path}.stack`, "center and wiggle offsets stack areas only");
	if (settings !== void 0 && (mark.x0 !== void 0 || mark.y0 !== void 0)) fail(`${path}.stack`, "a stacked bar takes no x0 or y0");
}
const LAYOUT_OFFSET = {
	zero: "none",
	normalize: "expand",
	center: "silhouette",
	wiggle: "wiggle"
};
const LAYOUT_ORDER = {
	input: "none",
	ascending: "ascending",
	descending: "descending",
	insideOut: "insideOut"
};
/**
* Stacks rows along the value channel within each category of the category
* channel. Bars keep one row per category and series present; areas get every
* series at every x, a missing one counting as zero, in x order.
*/
function stackRows(mark, rows, path, category, value, categoryName, valueName) {
	const settings = settingsOf(mark.stack ?? "zero", path);
	const seriesField = seriesFieldOf(mark);
	const categories = read(rows, category, `${path}.${categoryName}`);
	const values = read(rows, value, `${path}.${valueName}`);
	const seriesValues = seriesField === void 0 ? rows.map(() => "all") : read(rows, seriesField, `${path}.fill`);
	const pieces = /* @__PURE__ */ new Map();
	const categoryOrder = [];
	const categoryValue = /* @__PURE__ */ new Map();
	const seriesOrder = [];
	const seriesRow = /* @__PURE__ */ new Map();
	rows.forEach((row, i) => {
		const c = String(categories[i] ?? ""), s = String(seriesValues[i] ?? "");
		const amount = numeric(values[i] ?? null);
		if (!categoryValue.has(c)) {
			categoryValue.set(c, categories[i] ?? null);
			categoryOrder.push(c);
		}
		if (!seriesRow.has(s)) {
			seriesRow.set(s, row);
			seriesOrder.push(s);
		}
		const key = JSON.stringify([c, s]);
		const existing = pieces.get(key);
		const add = Number.isFinite(amount) ? amount : 0;
		pieces.set(key, existing === void 0 ? {
			category: c,
			series: s,
			row,
			value: add
		} : {
			...existing,
			value: existing.value + add
		});
	});
	if (mark.mark === "area") categoryOrder.sort((a, b) => numeric(categoryValue.get(a) ?? null) - numeric(categoryValue.get(b) ?? null));
	const amountOf = (c, s) => pieces.get(JSON.stringify([c, s]))?.value ?? 0;
	const layout = stack(categoryOrder.map((c) => Object.fromEntries(seriesOrder.map((s) => [s, amountOf(c, s)]))), {
		keys: seriesOrder,
		order: LAYOUT_ORDER[settings.order],
		offset: LAYOUT_OFFSET[settings.offset]
	});
	const order = [...layout].sort((a, b) => a.index - b.index).map((s) => s.key);
	const extents = /* @__PURE__ */ new Map();
	if (settings.offset === "zero") for (const c of categoryOrder) {
		let up = 0, down = 0;
		for (const s of order) {
			const amount = amountOf(c, s);
			if (amount >= 0) {
				extents.set(JSON.stringify([c, s]), [up, up + amount]);
				up += amount;
			} else {
				extents.set(JSON.stringify([c, s]), [down, down + amount]);
				down += amount;
			}
		}
	}
	else for (const series of layout) series.bands.forEach((band, i) => extents.set(JSON.stringify([categoryOrder[i] ?? "", series.key]), [band.y0, band.y1]));
	const categoryField = fieldOf(category);
	const out = [];
	const place = (c, s, row) => {
		const [start, end] = extents.get(JSON.stringify([c, s])) ?? [0, 0];
		const placed = {
			...row,
			[START]: start,
			[END]: end
		};
		out.push(categoryField === void 0 ? placed : {
			...placed,
			[categoryField]: categoryValue.get(c) ?? null
		});
	};
	if (mark.mark === "area") for (const s of seriesOrder) for (const c of categoryOrder) place(c, s, pieces.get(JSON.stringify([c, s]))?.row ?? seriesRow.get(s) ?? {});
	else for (const piece of pieces.values()) place(piece.category, piece.series, piece.row);
	return {
		rows: out,
		start: START,
		end: END
	};
}
//#endregion
//#region src/plot/compile.ts
const MARKS = {
	dot: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"r",
			"fill",
			"stroke",
			"symbol",
			"title"
		]
	},
	line: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"stroke",
			"title"
		]
	},
	area: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"y0",
			"fill",
			"title"
		]
	},
	bar: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"x0",
			"y0",
			"fill",
			"stroke",
			"title"
		]
	},
	box: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"fill",
			"stroke",
			"title"
		]
	},
	violin: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"fill",
			"stroke",
			"title"
		]
	},
	density: {
		required: ["x"],
		channels: [
			"x",
			"y",
			"fill",
			"stroke",
			"title"
		]
	},
	link: {
		required: ["x1", "y1"],
		channels: [
			"x1",
			"y1",
			"x2",
			"y2",
			"stroke",
			"title"
		]
	},
	arc: {
		required: ["value"],
		channels: [
			"value",
			"fill",
			"stroke",
			"text",
			"title"
		]
	},
	geo: {
		required: [],
		channels: [
			"fill",
			"stroke",
			"title"
		]
	},
	graticule: {
		required: [],
		channels: ["stroke"]
	},
	tree: {
		required: ["path"],
		channels: [
			"path",
			"fill",
			"stroke",
			"title"
		]
	},
	pack: {
		required: ["path", "value"],
		channels: [
			"path",
			"value",
			"fill",
			"title"
		]
	},
	chord: {
		required: [
			"source",
			"target",
			"value"
		],
		channels: [
			"source",
			"target",
			"value",
			"title"
		]
	},
	"arc-diagram": {
		required: ["source", "target"],
		channels: [
			"source",
			"target",
			"value",
			"fill",
			"stroke",
			"title"
		]
	},
	voronoi: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"fill",
			"stroke",
			"title"
		]
	},
	force: {
		required: ["source", "target"],
		channels: [
			"source",
			"target",
			"fill",
			"stroke",
			"title"
		]
	},
	treemap: {
		required: ["path", "value"],
		channels: [
			"path",
			"value",
			"fill",
			"title"
		]
	},
	sunburst: {
		required: ["path", "value"],
		channels: [
			"path",
			"value",
			"fill",
			"title"
		]
	},
	sankey: {
		required: [
			"source",
			"target",
			"value"
		],
		channels: [
			"source",
			"target",
			"value",
			"title"
		]
	},
	parallel: {
		required: [],
		channels: ["stroke", "title"]
	},
	rule: {
		required: [],
		channels: [
			"x",
			"y",
			"stroke",
			"title"
		]
	},
	text: {
		required: [
			"x",
			"y",
			"text"
		],
		channels: [
			"x",
			"y",
			"text",
			"fill",
			"title"
		]
	},
	cell: {
		required: ["x", "y"],
		channels: [
			"x",
			"y",
			"fill",
			"stroke",
			"title"
		]
	},
	rect: {
		required: [],
		channels: [
			"x",
			"y",
			"x1",
			"x2",
			"y1",
			"y2",
			"fill",
			"stroke",
			"title"
		]
	}
};
const OPTIONS = new Set([
	"mark",
	"data",
	"key",
	"opacity",
	"strokeWidth",
	"curve",
	"transform",
	"z",
	"anchor",
	"dx",
	"dy",
	"dense",
	"highlight",
	"bandwidth",
	"separator",
	"labels",
	"padding",
	"nodeWidth",
	"nodePadding",
	"dimensions",
	"thresholds",
	"stack",
	"group",
	"inset",
	"inner",
	"start",
	"end",
	"padAngle",
	"features",
	"step",
	"layout",
	"radial",
	"iterations",
	"distance",
	"strength"
]);
const TRANSFORMABLE = {
	line: [
		"regression",
		"loess",
		"window",
		"downsample"
	],
	area: ["window"]
};
const transformsFor = (mark) => mark === "line" ? TRANSFORMABLE.line : mark === "area" ? TRANSFORMABLE.area : [];
/** A mark's transforms as a list, in the order they apply. */
const isTransformList = (transform) => Array.isArray(transform);
const transformsOf = (mark) => {
	if (mark.mark === "rect" || !("transform" in mark) || mark.transform === void 0) return [];
	const transform = mark.transform;
	return isTransformList(transform) ? transform : [transform];
};
/** "a dot mark", "an area mark". */
const aMark = (mark) => `${/^[aeiou]/.test(mark) ? "an" : "a"} ${mark} mark`;
const isMarkType = (value) => isText(value) && Object.hasOwn(MARKS, value);
function validateMark(mark, path) {
	if (!isMarkType(mark.mark)) fail(`${path}.mark`, `unknown mark "${String(mark.mark)}"; expected one of ${Object.keys(MARKS).join(", ")}`);
	const rule = MARKS[mark.mark];
	for (const key of Object.keys(mark)) if (!OPTIONS.has(key) && !(mark.mark === "rect" && key === "prebinned") && !rule.channels.some((channel) => channel === key)) fail(`${path}.${key}`, `${aMark(mark.mark)} does not take ${key}`);
	for (const channel of rule.required) if (!(channel in mark)) fail(`${path}.${channel}`, `${aMark(mark.mark)} needs ${channel}`);
	if (mark.mark === "dot" && mark.dense === true && mark.symbol !== void 0) fail(`${path}.symbol`, "a dense dot mark draws circles only");
	if (mark.mark === "dot" && isConstant(mark.symbol) && !isSymbol(mark.symbol.value)) fail(`${path}.symbol`, `unknown symbol "${String(mark.symbol.value)}"`);
	if (mark.mark === "density") validateDensity(mark, path);
	if (mark.mark === "rect") validateRect(mark, path);
	if (mark.mark === "arc") validateArc(mark, path);
	if (mark.mark === "bar" || mark.mark === "area") validateStacking(mark, path);
	if (mark.mark === "rule" && "x" in mark === "y" in mark) fail(path, "a rule mark takes exactly one of x and y");
	if ("transform" in mark && mark.transform !== void 0) {
		const many = Array.isArray(mark.transform);
		transformsOf(mark).forEach((step, i) => {
			const type = step.type;
			if (!transformsFor(mark.mark).includes(String(type))) fail(`${path}.transform${many ? `[${i}]` : ""}.type`, `${aMark(mark.mark)} cannot take a ${String(type)} transform`);
		});
	}
}
const DEFAULT_MARGINS = {
	top: 20,
	right: 16,
	bottom: 40,
	left: 52
};
const FACET_GAP_X = 24;
const FACET_GAP_Y = 44;
const FACET_HEADER = 30;
function uniqueValues(rowSets, field) {
	const values = [];
	for (const rows of rowSets) for (const row of rowsOf(rows)) if (Object.hasOwn(row, field)) {
		const value = String(row[field]);
		if (!values.includes(value)) values.push(value);
	}
	return values;
}
function facetCells(spec, rowSets) {
	const margins = {
		...DEFAULT_MARGINS,
		...spec.margins
	};
	const inner = {
		left: margins.left,
		top: margins.top,
		width: spec.width - margins.left - margins.right,
		height: spec.height - margins.top - margins.bottom
	};
	if (!(inner.width > 0 && inner.height > 0)) fail("margins", "leave no room to plot");
	const fx = spec.facet?.x, fy = spec.facet?.y;
	const columns = fx === void 0 ? [void 0] : uniqueValues(rowSets, fx);
	const rows = fy === void 0 ? [void 0] : uniqueValues(rowSets, fy);
	if (columns.length === 0) fail("facet.x", `field "${fx}" is missing from the data`);
	if (rows.length === 0) fail("facet.y", `field "${fy}" is missing from the data`);
	const faceted = fx !== void 0 || fy !== void 0;
	const header = faceted ? FACET_HEADER : 0;
	const width = (inner.width - FACET_GAP_X * (columns.length - 1)) / columns.length;
	const height = (inner.height - FACET_GAP_Y * (rows.length - 1)) / rows.length - header;
	if (!(width > 0 && height > 0)) fail("facet", "the plot is too small for this many facets");
	return rows.flatMap((ry, j) => columns.map((cx, i) => {
		const left = inner.left + i * (width + FACET_GAP_X);
		const top = inner.top + j * (height + header + FACET_GAP_Y) + header;
		const label = [cx, ry].filter((v) => v !== void 0).join(" · ");
		const cell = {
			key: faceted ? JSON.stringify([cx ?? null, ry ?? null]) : "plot",
			label,
			bounds: {
				left,
				top,
				right: left + width,
				bottom: top + height,
				width,
				height
			}
		};
		if (cx !== void 0 && ry !== void 0) return {
			...cell,
			fx: cx,
			fy: ry
		};
		if (cx !== void 0) return {
			...cell,
			fx: cx
		};
		if (ry !== void 0) return {
			...cell,
			fy: ry
		};
		return cell;
	}));
}
/** Each facet row's index in the full rows; facet rows keep their order. */
function originOf(data, facet) {
	const rows = rowsOf(data), facetRows = rowsOf(facet);
	const origin = [];
	let next = 0;
	for (let i = 0; i < rows.length && next < facetRows.length; i += 1) if (rows[i] === facetRows[next]) {
		origin.push(i);
		next += 1;
	}
	return origin;
}
/** A facet's rows; without a facet field, the data as given, so columns stay columns. */
function inFacet(data, field, value) {
	if (field === void 0 || value === void 0) return data;
	const rows = rowsOf(data);
	return rows.some((row) => Object.hasOwn(row, field)) ? rows.filter((row) => String(row[field]) === value) : data;
}
const X = "\0x", Y = "\0y", LO = "\0lo", HI = "\0hi";
/** A channel as the mark draws it: a transform's override, or the mark's own. */
const channel = (p, name) => p.channels[name] ?? channelOf(p.mark, name);
function seriesOf(rows, field) {
	if (field === void 0) return [["all", rows]];
	const groups = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const key = String(row[field] ?? "");
		const group = groups.get(key);
		if (group === void 0) groups.set(key, [row]);
		else group.push(row);
	}
	return [...groups];
}
function applyTransform(mark, transform, rows, path, plotWidth, x, y) {
	const xs = read(rows, x ?? "", `${path}.x`).map(numeric);
	const ys = read(rows, y ?? "", `${path}.y`).map(numeric);
	const z = mark.mark === "line" || mark.mark === "area" ? mark.z ?? (mark.mark === "line" ? fieldOf(mark.stroke) : fieldOf(mark.fill)) : void 0;
	const indexed = rows.map((row, i) => ({
		...row,
		[X]: xs[i] ?? NaN,
		[Y]: ys[i] ?? NaN
	}));
	const xy = {
		x: (r) => numeric(r[X] ?? null),
		y: (r) => numeric(r[Y] ?? null)
	};
	const out = [];
	const bandRows = [];
	for (const [, series] of seriesOf(indexed, z)) {
		const carry = z === void 0 || series[0] === void 0 ? {} : { [z]: series[0][z] ?? null };
		switch (transform.type) {
			case "regression":
				try {
					const fit = polynomialRegression(series, xy, { degree: transform.degree ?? 1 });
					const [lo, hi] = spanOf(series.map(xy.x).filter(Number.isFinite)) ?? [0, 0];
					for (let i = 0; i <= 60; i += 1) {
						const at = lo + (hi - lo) * i / 60;
						const interval = fit.interval(at, transform.level ?? .95);
						out.push({
							...carry,
							[X]: at,
							[Y]: interval.fit
						});
						if (transform.band ?? true) bandRows.push({
							...carry,
							[X]: at,
							[LO]: interval.lower,
							[HI]: interval.upper
						});
					}
				} catch (error) {
					if (!(error instanceof RegressionInputError)) throw error;
					fail(path, error.message);
				}
				break;
			case "loess":
				for (const p of loess(series, xy, { bandwidth: transform.bandwidth ?? .3 })) out.push({
					...carry,
					[X]: p.x,
					[Y]: p.y
				});
				break;
			case "window": {
				const smoothed = movingWindow(series.map(xy.y), {
					size: transform.size,
					reduce: transform.reduce,
					anchor: transform.anchor ?? "trailing"
				});
				series.forEach((row, i) => out.push({
					...row,
					[Y]: smoothed[i] ?? NaN
				}));
				break;
			}
			case "downsample": {
				const sorted = series.filter((r) => Number.isFinite(xy.x(r)) && Number.isFinite(xy.y(r)));
				const width = Math.max(1, Math.round(plotWidth));
				out.push(...transform.method === "m4" ? m4(sorted, xy, { width }) : lttb(sorted, xy, Math.max(3, width)));
				break;
			}
		}
	}
	return bandRows.length > 0 ? {
		rows: out,
		x: X,
		y: Y,
		band: bandRows
	} : {
		rows: out,
		x: X,
		y: Y
	};
}
/**
* Marks whose rows are derived rather than drawn as given: a one-dimensional
* density becomes its curve. Runs per facet, before scales are resolved, so
* the axes cover what is drawn.
*/
function derive(p, spec) {
	const { mark } = p;
	if (mark.mark === "rect" && mark.transform !== void 0) {
		const binned = binRows(mark, rowsOf(p.rows), p.path);
		return {
			...p,
			rows: binned.rows,
			channels: {
				...p.channels,
				...binned.channels
			},
			replaced: true,
			labels: binned.label === void 0 ? p.labels : {
				...p.labels,
				y: binned.label
			}
		};
	}
	if ((mark.mark === "bar" || mark.mark === "area") && mark.stack !== void 0) {
		const vertical = mark.mark === "area" || barIsVertical(p, spec);
		const category = channel(p, vertical ? "x" : "y"), value = channel(p, vertical ? "y" : "x");
		if (category === void 0 || value === void 0) return p;
		const stacked = stackRows(mark, rowsOf(p.rows), p.path, category, value, vertical ? "x" : "y", vertical ? "y" : "x");
		return {
			...p,
			rows: stacked.rows,
			channels: vertical ? {
				...p.channels,
				y: stacked.end,
				y0: stacked.start
			} : {
				...p.channels,
				x: stacked.end,
				x0: stacked.start
			},
			replaced: true
		};
	}
	if (mark.mark === "density" && isOneDimensional(mark)) {
		const curve = densityRows(mark, rowsOf(p.rows), p.path);
		return {
			...p,
			rows: curve.rows,
			channels: {
				...p.channels,
				x: curve.x,
				y: curve.y
			},
			replaced: true,
			labels: {
				...p.labels,
				y: "density"
			}
		};
	}
	return p;
}
/**
* Whether a bar stands on the x axis, before scales are resolved: the band axis
* is the one the spec says, or else the one whose channel holds strings.
*/
function barIsVertical(p, spec) {
	if (spec.x?.type === "band") return true;
	if (spec.y?.type === "band") return false;
	const textual = (name) => {
		const own = channel(p, name);
		const values = own === void 0 ? [] : read(p.rows, own, `${p.path}.${name}`);
		return values.length > 0 && values.every((v) => v === null || isText(v) || isFlag(v));
	};
	if (textual("x")) return true;
	if (textual("y")) return false;
	return fail(p.path, "a stacked bar needs one band axis; give x or y the type band");
}
const axisScaleOf = (type, spec) => {
	switch (type) {
		case "log": return spec.base === void 0 ? { type: "log" } : {
			type: "log",
			base: spec.base
		};
		case "symlog": return spec.constant === void 0 ? { type: "symlog" } : {
			type: "symlog",
			constant: spec.constant
		};
		case "pow": return {
			type: "pow",
			exponent: spec.exponent ?? .5
		};
		case "time": return spec.zone === void 0 ? { type: "time" } : {
			type: "time",
			zone: spec.zone
		};
		default: return { type: "linear" };
	}
};
/** Which channels feed each position axis, and whether a mark wants that axis to include zero. */
/** The channels that place a mark along each axis. */
const AXIS_CHANNELS = {
	x: [
		"x",
		"x0",
		"x1",
		"x2"
	],
	y: [
		"y",
		"y0",
		"y1",
		"y2"
	]
};
function axisValues(prepared, axis) {
	const source = [];
	const values = [];
	const fields = /* @__PURE__ */ new Set();
	let zero = false;
	for (const p of prepared) {
		const label = p.labels[axis];
		if (label !== void 0) fields.add(label);
		for (const name of AXIS_CHANNELS[axis]) {
			const own = channelOf(p.mark, name);
			const drawn = channel(p, name);
			if (drawn === void 0) continue;
			const field = fieldOf(own);
			if (field !== void 0 && name === axis && label === void 0) fields.add(field);
			if (own !== void 0 && !p.replaced) append(source, read(p.source, own, `${p.path}.${name}`));
			append(values, read(p.rows, drawn, `${p.path}.${name}`));
		}
		if (axis === "y" && p.band !== void 0) append(values, p.band.flatMap((r) => [r[LO] ?? null, r[HI] ?? null]));
		if (axis === "y" && p.mark.mark === "area" && channel(p, "y0") === void 0) zero = true;
		if (axis === "y" && p.mark.mark === "density" && isOneDimensional(p.mark)) zero = true;
		if (p.mark.mark === "rect" && channel(p, axis === "x" ? "x1" : "y1") === void 0 && channel(p, axis === "x" ? "x2" : "y2") !== void 0) zero = true;
		if (p.mark.mark === "bar" && channel(p, "y0") === void 0 && channel(p, "x0") === void 0) zero = true;
	}
	return {
		source,
		values,
		fields: [...fields],
		zero
	};
}
function inferType(values, axis) {
	const present = values.filter((v) => v !== null);
	if (present.length === 0) return "linear";
	if (present.every((v) => isNumber(v))) return "linear";
	if (present.every((v) => isText(v) && ISO_DATE.test(v))) return "time";
	if (present.every((v) => isText(v) || isFlag(v))) return "band";
	return fail(axis, "mixes numbers with strings; give the axis a type");
}
function resolveScale(prepared, axis, spec = {}) {
	const { source, values, fields, zero } = axisValues(prepared, axis);
	const usedByBar = prepared.some((p) => [
		"bar",
		"cell",
		"box",
		"violin"
	].includes(p.mark.mark));
	if (values.length === 0 && spec.domain === void 0 && !usedByBar) return null;
	const type = spec.type ?? inferType(source.length > 0 ? source : values, axis);
	const label = spec.label ?? (fields.length === 1 ? fields[0] ?? "" : "");
	if (type === "band") {
		if (source.some((v) => isNumber(v))) fail(axis, "a band axis takes strings or booleans, not numbers");
		const explicit = spec.domain;
		if (explicit !== void 0 && !explicit.every((v) => isText(v))) fail(`${axis}.domain`, "a band domain lists strings");
		const seen = [];
		for (const v of values) if (v !== null && !seen.includes(String(v))) seen.push(String(v));
		return {
			type,
			domain: explicit ?? seen,
			label,
			spec
		};
	}
	const explicit = spec.domain;
	if (explicit !== void 0 && !(explicit.length === 2 && explicit.every((v) => isNumber(v)))) fail(`${axis}.domain`, "a continuous domain is [min, max]");
	const scale = axisScaleOf(type, spec);
	const numbers = values.map(numeric);
	const range = explicit;
	if (type === "log" && range !== void 0 && !(range[0] > 0 && range[1] > 0)) fail(`${axis}.domain`, "a log domain must be positive");
	if (type === "log" && spec.zero === true) fail(`${axis}.zero`, "a log axis cannot include zero");
	if (type === "log" && spec.base !== void 0 && !(spec.base > 0 && spec.base !== 1)) fail(`${axis}.base`, "must be positive and not one");
	if (type === "pow" && spec.exponent !== void 0 && !(Number.isFinite(spec.exponent) && spec.exponent !== 0)) fail(`${axis}.exponent`, "must be finite and non-zero");
	if (type === "symlog" && spec.constant !== void 0 && !(spec.constant > 0)) fail(`${axis}.constant`, "must be positive");
	return {
		type,
		domain: resolveDomain(numbers, range, (spec.zero ?? zero) && type !== "log", scale),
		label,
		spec
	};
}
/** The parameters an inverse needs beyond the domain and range. */
const scaleParameters = (scale) => scale.type === "pow" ? { exponent: scale.exponent } : scale.type === "symlog" ? { constant: scale.constant ?? 1 } : {};
function frameFor(width, height, bounds) {
	return {
		width,
		height,
		margins: {
			left: bounds.left,
			top: bounds.top,
			right: width - bounds.right,
			bottom: height - bounds.bottom
		}
	};
}
function buildScale(info, axis, bounds, spec) {
	const range = axis === "x" ? [bounds.left, bounds.right] : [bounds.bottom, bounds.top];
	const orientation = axis === "x" ? "bottom" : "left";
	const format = info.spec.format;
	const formatValue = format === void 0 ? void 0 : plotValueFormatter(format, `${axis}.format`);
	const shown = info.spec.axis ?? true;
	const grid = shown && (info.spec.grid ?? info.type !== "band");
	if (info.type === "band") {
		const domain = info.domain;
		const padding = info.spec.padding ?? .1;
		if (!(padding >= 0 && padding < 1)) fail(`${axis}.padding`, "must be in [0, 1)");
		const scale = band({
			domain: [...domain],
			range: axis === "x" ? range : [bounds.top, bounds.bottom],
			paddingInner: padding,
			paddingOuter: padding / 2
		});
		const known = new Set(domain);
		const start = (v) => v !== null && known.has(String(v)) ? scale.position(String(v)) : void 0;
		const place = (v) => {
			const s = start(v);
			return s === void 0 ? void 0 : s + scale.bandwidth / 2;
		};
		const labels = formatValue === void 0 ? domain : domain.map(formatValue);
		const widest = labels.reduce((most, label) => Math.max(most, label.length), 1);
		const every = axis === "x" ? Math.max(1, Math.ceil((widest * 6.5 + 8) / scale.step)) : Math.max(1, Math.ceil(16 / scale.step));
		const ticks = domain.map((value, i) => ({
			value,
			position: place(value) ?? 0,
			label: shown && i % every === 0 ? labels[i] ?? value : ""
		}));
		return {
			axis: withAxisFormat({
				type: "band",
				orientation,
				domain,
				label: info.label,
				ticks,
				grid,
				range
			}, format),
			place,
			start,
			bandwidth: scale.bandwidth,
			baseline: axis === "x" ? bounds.left : bounds.bottom
		};
	}
	const domain = info.domain;
	const scale = axisScaleOf(info.type, info.spec);
	const layout = axis === "x" ? chartLayout(frameFor(spec.width, spec.height, bounds), domain, [0, 1], { x: scale }) : chartLayout(frameFor(spec.width, spec.height, bounds), [0, 1], domain, { y: scale });
	const project = axis === "x" ? layout.x : layout.y;
	const place = (v) => {
		const n = numeric(v);
		if (!Number.isFinite(n) || info.type === "log" && n <= 0) return void 0;
		const p = project(n);
		return Number.isFinite(p) ? p : void 0;
	};
	const span = axis === "x" ? bounds.width / 90 : bounds.height / 50;
	const count = info.spec.ticks ?? Math.max(2, Math.min(10, Math.round(span)));
	if (!(Number.isInteger(count) && count >= 2)) fail(`${axis}.ticks`, "must be an integer of at least two");
	const ticks = axisTicks(domain, project, count, scale).map((t) => ({
		value: t.value,
		position: t.position,
		label: shown ? formatValue?.(t.value) ?? t.label ?? String(t.value) : ""
	}));
	const lo = Math.min(...domain), hi = Math.max(...domain);
	const baseline = lo <= 0 && hi >= 0 && info.type !== "log" ? project(0) : project(lo);
	return {
		axis: withAxisFormat({
			type: info.type,
			orientation,
			domain,
			label: info.label,
			ticks,
			grid,
			range,
			...scaleParameters(scale)
		}, format),
		place,
		start: place,
		bandwidth: 0,
		baseline
	};
}
const SCHEMES = Object.fromEntries(Object.entries(schemes_exports).filter((entry) => Array.isArray(entry[1])));
const COLOR_CHANNELS = ["fill", "stroke"];
function resolveColor(prepared, spec = {}) {
	const values = [];
	const fields = /* @__PURE__ */ new Set();
	for (const p of prepared) {
		if (p.mark.mark === "sankey" || p.mark.mark === "chord") {
			fields.add("node");
			values.push(...read(p.source, p.mark.source, `${p.path}.source`).map((v) => v === null ? null : String(v)), ...read(p.source, p.mark.target, `${p.path}.target`).map((v) => v === null ? null : String(v)));
		}
		for (const name of COLOR_CHANNELS) {
			const field = fieldOf(channelOf(p.mark, name));
			if (field === void 0) continue;
			fields.add(field);
			append(values, read(p.replaced ? p.rows : p.source, field, `${p.path}.${name}`));
		}
	}
	if (fields.size === 0) return null;
	const present = values.filter((v) => v !== null);
	const type = spec.type ?? (present.every((v) => isNumber(v)) ? "sequential" : "categorical");
	const label = spec.label ?? (fields.size === 1 ? [...fields][0] ?? "" : "");
	const showLegend = spec.legend ?? true;
	const schemeName = spec.scheme ?? (type === "categorical" ? "tableau10" : type === "sequential" ? "viridis" : "rdBu");
	const scheme = SCHEMES[schemeName];
	if (scheme === void 0) return fail("color.scheme", `unknown scheme "${schemeName}"`);
	if (spec.range !== void 0 && spec.range.length === 0) fail("color.range", "needs at least one colour");
	if (type === "categorical") {
		const palette = spec.range ?? scheme;
		const domain = spec.domain === void 0 ? [...new Set(present.map(String))] : spec.domain.map(String);
		const paint = (v) => palette[Math.max(0, domain.indexOf(String(v))) % palette.length] ?? "currentColor";
		return {
			paint,
			fields: [...fields],
			legend: showLegend ? {
				kind: "categorical",
				label,
				entries: domain.map((key) => ({
					key,
					label: key,
					color: paint(key)
				}))
			} : null
		};
	}
	const numbers = present.map(numeric).filter(Number.isFinite);
	if (spec.domain !== void 0 && !(spec.domain.length === 2 && spec.domain.every((v) => isNumber(v)))) fail("color.domain", "a continuous colour domain is [min, max]");
	const explicit = spec.domain;
	const span = spanOf(numbers);
	const lo = explicit?.[0] ?? span?.[0] ?? 0;
	const hi = explicit?.[1] ?? span?.[1] ?? 1;
	const interpolator = interpolateRgbBasis(scheme);
	const toColor = type === "diverging" ? divergingScale({
		domain: [
			lo,
			lo < 0 && hi > 0 ? 0 : (lo + hi) / 2,
			hi
		],
		interpolator
	}) : colorScale({
		domain: [lo, hi],
		interpolator
	});
	const paint = (v) => {
		const n = numeric(v);
		return Number.isFinite(n) ? toColor(n) : "currentColor";
	};
	const stops = Array.from({ length: 9 }, (_, i) => toColor(lo + (hi - lo) * i / 8));
	return {
		paint,
		fields: [...fields],
		legend: showLegend ? {
			kind: "continuous",
			label,
			domain: [lo, hi],
			stops
		} : null
	};
}
const isSymbol = (value) => SYMBOLS_FILL.some((symbol) => symbol === value);
/** Symbols for dot marks' symbol fields, in order of appearance unless the spec says. */
function resolveSymbol(prepared, spec) {
	const values = [];
	const fields = /* @__PURE__ */ new Set();
	for (const p of prepared) {
		const field = p.mark.mark === "dot" ? fieldOf(p.mark.symbol) : void 0;
		if (field === void 0) continue;
		fields.add(field);
		append(values, read(p.source, field, `${p.path}.symbol`));
	}
	if (fields.size === 0) return null;
	const options = spec.symbol ?? {};
	const range = options.range ?? SYMBOLS_FILL;
	if (range.length === 0) fail("symbol.range", "needs at least one symbol");
	range.forEach((symbol, i) => {
		if (!isSymbol(symbol)) fail(`symbol.range[${i}]`, `unknown symbol "${String(symbol)}"`);
	});
	const domain = options.domain ?? [...new Set(values.filter((v) => v !== null).map(String))];
	const symbolOf = (v) => range[Math.max(0, domain.indexOf(String(v))) % range.length] ?? "circle";
	const label = options.label ?? (fields.size === 1 ? [...fields][0] ?? "" : "");
	return {
		symbolOf,
		fields: [...fields],
		legend: options.legend ?? true ? {
			kind: "symbol",
			label,
			entries: domain.map((key) => ({
				key,
				label: key,
				symbol: symbolOf(key),
				path: symbolPath(symbolOf(key), 64)
			}))
		} : null
	};
}
/**
* The plot's legends. A categorical colour and a symbol that encode the same
* single field share one legend: each symbol entry carries its colour.
*/
function legendsOf(color, symbol) {
	const colour = color?.legend ?? null;
	const glyphs = symbol?.legend ?? null;
	if (color !== null && symbol !== null && color.fields.length === 1 && symbol.fields.length === 1 && color.fields[0] === symbol.fields[0] && colour?.kind === "categorical" && glyphs?.kind === "symbol") return [{
		...glyphs,
		entries: glyphs.entries.map((entry) => ({
			...entry,
			color: color.paint(entry.key)
		}))
	}];
	return [colour, glyphs].filter((legend) => legend !== null);
}
function resolveSize(prepared, spec) {
	const range = spec.r?.range ?? [2, 10];
	if (!(range[0] >= 0 && range[1] >= range[0])) fail("r.range", "must be [min, max] with 0 <= min <= max");
	const values = prepared.flatMap((p) => {
		const field = p.mark.mark === "dot" ? fieldOf(p.mark.r) : void 0;
		return field === void 0 ? [] : read(p.source, field, `${p.path}.r`).map(numeric).filter(Number.isFinite);
	});
	const scale = sqrt({
		domain: [0, Math.max(0, spanOf(values)?.[1] ?? 0) || 1],
		range: [range[0], range[1]]
	});
	return (v) => {
		const n = numeric(v);
		return Number.isFinite(n) && n >= 0 ? scale(n) : range[0];
	};
}
/** Many dots as one packed graphic: typed positions, palette indices and row indices. */
function packPoints(key, xs, ys, x, y, fills, radii, uniformRadius, opacity, dims, origin) {
	const n = xs.length;
	const px = new Float64Array(n), py = new Float64Array(n), rows = new Uint32Array(n), paint = new Uint16Array(n), dimmed = dims === void 0 ? void 0 : new Uint8Array(n);
	const radius = uniformRadius ? radii[0] ?? 3 : new Float64Array(n);
	const palette = [];
	const paletteIndex = /* @__PURE__ */ new Map();
	let count = 0;
	for (let i = 0; i < n; i += 1) {
		const cx = x.place(xs[i] ?? null), cy = y.place(ys[i] ?? null);
		if (cx === void 0 || cy === void 0) continue;
		const fill = fills[i] ?? "currentColor";
		let colour = paletteIndex.get(fill);
		if (colour === void 0) {
			colour = palette.length;
			palette.push(fill);
			paletteIndex.set(fill, colour);
		}
		px[count] = cx;
		py[count] = cy;
		rows[count] = origin?.[i] ?? i;
		paint[count] = colour;
		if (dimmed !== void 0) dimmed[count] = (dims?.[i] ?? 1) < 1 ? 1 : 0;
		if (radius instanceof Float64Array) radius[count] = radii[i] ?? 3;
		count += 1;
	}
	const packed = {
		kind: "points",
		key,
		count,
		xs: px.subarray(0, count),
		ys: py.subarray(0, count),
		radius: radius instanceof Float64Array ? radius.subarray(0, count) : radius,
		palette,
		paint: paint.subarray(0, count),
		rows: rows.subarray(0, count),
		opacity
	};
	return dimmed === void 0 ? packed : {
		...packed,
		dimmed: dimmed.subarray(0, count)
	};
}
/**
* A dense dot mark packed into typed arrays. It reads its channels through the
* column-aware readers and never builds rows, so a column table stays columns.
* Dense marks carry no per-row keys or titles.
*/
function denseDots(p, mark, context) {
	const { rows, path, index } = p;
	const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
	const xs = read(rows, channel(p, "x") ?? mark.x, `${path}.x`), ys = read(rows, channel(p, "y") ?? mark.y, `${path}.y`);
	const fills = paintOf(rows, mark.fill, `${path}.fill`, context, mark.stroke === void 0 ? "currentColor" : "none");
	if (mark.stroke !== void 0) paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
	const radii = mark.r === void 0 ? fillRows(rows, 3) : read(rows, mark.r, `${path}.r`).map((v) => isConstant(mark.r) ? numeric(v) : context.size(v));
	return packPoints(`${index}:points`, xs, ys, x, y, fills, radii, mark.r === void 0 || isConstant(mark.r), mark.opacity ?? 1, mark.highlight === void 0 ? void 0 : highlightFactors(rows, mark.highlight, path), p.origin);
}
function markGraphics(p, context) {
	const { mark, path, index } = p;
	if (mark.mark === "dot" && mark.dense === true) return [denseDots(p, mark, context)];
	const rows = rowsOf(p.rows);
	const opacity = mark.opacity ?? 1;
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const dims = highlightFactors(rows, mark.highlight, path);
	switch (mark.mark) {
		case "dot": {
			if (rows.length === 0) return [];
			const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
			const xs = read(rows, channel(p, "x") ?? mark.x, `${path}.x`), ys = read(rows, channel(p, "y") ?? mark.y, `${path}.y`);
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, mark.stroke === void 0 ? "currentColor" : "none");
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
			const radii = mark.r === void 0 ? rows.map(() => 3) : read(rows, mark.r, `${path}.r`).map((v) => isConstant(mark.r) ? numeric(v) : context.size(v));
			const glyphs = mark.symbol === void 0 ? void 0 : read(rows, mark.symbol, `${path}.symbol`).map((v) => isConstant(mark.symbol) ? isSymbol(v) ? v : "circle" : context.symbol?.symbolOf(v) ?? "circle");
			return rows.flatMap((_, i) => {
				const cx = x.place(xs[i] ?? null), cy = y.place(ys[i] ?? null);
				if (cx === void 0 || cy === void 0) return [];
				const glyph = glyphs?.[i] ?? "circle";
				const r = radii[i] ?? 3;
				if (glyph !== "circle") return [{
					kind: "path",
					key: keys[i] ?? `${index}:${i}`,
					d: symbolPath(glyph, Math.PI * r * r),
					translate: [cx, cy],
					fill: fills[i] ?? "currentColor",
					stroke: strokes[i] ?? "none",
					strokeWidth: mark.strokeWidth ?? 1,
					opacity: opacity * (dims[i] ?? 1),
					...withTitle(titles[i])
				}];
				return [{
					kind: "circle",
					key: keys[i] ?? `${index}:${i}`,
					cx,
					cy,
					r: radii[i] ?? 3,
					fill: fills[i] ?? "currentColor",
					stroke: strokes[i] ?? "none",
					strokeWidth: mark.strokeWidth ?? 1,
					opacity: opacity * (dims[i] ?? 1),
					...withTitle(titles[i])
				}];
			});
		}
		case "line":
		case "area": {
			const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
			const z = mark.z ?? (mark.mark === "line" ? fieldOf(mark.stroke) : fieldOf(mark.fill));
			const graphics = [];
			const paintChannel = mark.mark === "line" ? mark.stroke : mark.fill;
			if (p.band !== void 0) for (const [key, series] of seriesOf(p.band, z)) {
				const upper = series.map((r) => [x.place(r[X] ?? null) ?? NaN, y.place(r[HI] ?? null) ?? NaN]);
				const lower = series.map((r) => [x.place(r[X] ?? null) ?? NaN, y.place(r[LO] ?? null) ?? NaN]);
				const d = area(upper.filter((pt) => pt.every(Number.isFinite)), lower.filter((pt) => pt.every(Number.isFinite)));
				const color = paintOf(series.slice(0, 1), paintChannel, `${path}.stroke`, context, "currentColor")[0] ?? "currentColor";
				if (d !== null) graphics.push({
					kind: "path",
					key: `${key}:band`,
					d,
					fill: color,
					stroke: "none",
					strokeWidth: 0,
					opacity: .2 * opacity
				});
			}
			for (const [key, series] of seriesOf(rows, z)) {
				const xs = read(series, channel(p, "x") ?? mark.x, `${path}.x`), ys = read(series, channel(p, "y") ?? mark.y, `${path}.y`);
				const points = series.map((_, i) => [x.place(xs[i] ?? null) ?? NaN, y.place(ys[i] ?? null) ?? NaN]);
				const color = paintOf(series.slice(0, 1), paintChannel, `${path}.${mark.mark === "line" ? "stroke" : "fill"}`, context, "currentColor")[0] ?? "currentColor";
				const title = titlesOf(series.slice(0, 1), mark.title, `${path}.title`)[0];
				const lit = mark.highlight === void 0 ? 1 : Math.max(...highlightFactors(series, mark.highlight, path));
				const curve = mark.curve === void 0 ? {} : { curve: mark.curve };
				if (mark.mark === "line") {
					const d = line(points, {
						...curve,
						defined: (pt) => pt.every(Number.isFinite)
					}) ?? "";
					if (d !== "") graphics.push({
						kind: "path",
						key,
						d,
						fill: "none",
						stroke: color,
						strokeWidth: mark.strokeWidth ?? 1.5,
						opacity: opacity * lit,
						...withTitle(title)
					});
				} else {
					const finite = points.filter((pt) => pt.every(Number.isFinite));
					const start = channel(p, "y0");
					const d = area(finite, start === void 0 ? y.baseline : read(series, start, `${path}.y0`).map((v, i) => [points[i]?.[0] ?? NaN, y.place(v) ?? NaN]).filter((pt) => pt.every(Number.isFinite)), curve);
					if (d !== null) graphics.push({
						kind: "path",
						key,
						d,
						fill: color,
						stroke: "none",
						strokeWidth: 0,
						opacity: (mark.opacity ?? .8) * lit,
						...withTitle(title)
					});
				}
			}
			return graphics;
		}
		case "bar": {
			const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
			const vertical = x.axis.type === "band";
			if (vertical === (y.axis.type === "band")) fail(path, "a bar mark needs exactly one band axis");
			const xs = read(rows, channel(p, "x") ?? mark.x, `${path}.x`), ys = read(rows, channel(p, "y") ?? mark.y, `${path}.y`);
			const from = channel(p, vertical ? "y0" : "x0");
			const starts = from === void 0 ? void 0 : read(rows, from, `${path}.${vertical ? "y0" : "x0"}`);
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
			const category = vertical ? x : y, value = vertical ? y : x;
			const groupField = mark.group === true ? seriesFieldOf(mark) : void 0;
			const groups = groupField === void 0 ? [] : read(rows, groupField, `${path}.z`).map(String);
			const series = [...new Set(groups)];
			const thickness = category.bandwidth / Math.max(1, series.length);
			return rows.flatMap((_, i) => {
				const offset = groupField === void 0 ? 0 : series.indexOf(groups[i] ?? "") * thickness;
				const band = category.start(vertical ? xs[i] ?? null : ys[i] ?? null);
				const start = band === void 0 ? void 0 : band + offset;
				const end = value.place(vertical ? ys[i] ?? null : xs[i] ?? null);
				const base = starts === void 0 ? value.baseline : value.place(starts[i] ?? null);
				if (start === void 0 || end === void 0 || base === void 0) return [];
				const lo = Math.min(end, base), extent = Math.abs(end - base);
				const rect = vertical ? {
					x: start,
					y: lo,
					width: thickness,
					height: extent
				} : {
					x: lo,
					y: start,
					width: extent,
					height: thickness
				};
				return [{
					kind: "rect",
					key: keys[i] ?? `${index}:${i}`,
					...rect,
					fill: fills[i] ?? "currentColor",
					stroke: strokes[i] ?? "none",
					opacity: opacity * (dims[i] ?? 1),
					...withTitle(titles[i])
				}];
			});
		}
		case "box": return boxGraphics(mark, rows, path, context);
		case "violin": return violinGraphics(mark, rows, path, context);
		case "link": return linkGraphics(mark, rows, path, index, context);
		case "density": return densityGraphics(mark, rows, path, context);
		case "rect": return rectGraphics(mark, rows, path, index, context, (name) => channel(p, name));
		case "arc": return arcGraphics(mark, rows, path, index, context);
		case "geo":
		case "graticule": return fail(path, `a ${mark.mark} mark needs the plot to have a projection`);
		case "tree": return treeGraphics(mark, rows, path, context);
		case "pack": return packGraphics(mark, rows, path, context);
		case "chord": return chordGraphics(mark, rows, path, context);
		case "arc-diagram": return arcDiagramGraphics(mark, rows, path, context);
		case "force": return forceGraphics(mark, rows, path, context);
		case "voronoi": return voronoiGraphics(mark, rows, path, index, context);
		case "treemap": return treemapGraphics(mark, rows, path, context);
		case "sunburst": return sunburstGraphics(mark, rows, path, context);
		case "sankey": return sankeyGraphics(mark, rows, path, context);
		case "parallel": return parallelGraphics(mark, rows, path, index, context);
		case "rule": {
			const vertical = mark.x !== void 0;
			const scale = requireScale(vertical ? context.x : context.y, path, vertical ? "x" : "y");
			const values = read(rows, (vertical ? mark.x : mark.y) ?? "", `${path}.${vertical ? "x" : "y"}`);
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
			const { bounds } = context;
			return rows.flatMap((_, i) => {
				const at = scale.place(values[i] ?? null);
				if (at === void 0) return [];
				const ends = vertical ? {
					x1: at,
					x2: at,
					y1: bounds.top,
					y2: bounds.bottom
				} : {
					x1: bounds.left,
					x2: bounds.right,
					y1: at,
					y2: at
				};
				return [{
					kind: "line",
					key: keys[i] ?? `${index}:${i}`,
					...ends,
					stroke: strokes[i] ?? "currentColor",
					strokeWidth: mark.strokeWidth ?? 1,
					opacity,
					...withTitle(titles[i])
				}];
			});
		}
		case "text": {
			const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
			const xs = read(rows, mark.x, `${path}.x`), ys = read(rows, mark.y, `${path}.y`), texts = read(rows, mark.text, `${path}.text`);
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
			return rows.flatMap((_, i) => {
				const tx = x.place(xs[i] ?? null), ty = y.place(ys[i] ?? null);
				const text = texts[i];
				if (tx === void 0 || ty === void 0 || text === null || text === void 0) return [];
				return [{
					kind: "text",
					key: keys[i] ?? `${index}:${i}`,
					x: tx + (mark.dx ?? 0),
					y: ty + (mark.dy ?? 0),
					text: String(text),
					fill: fills[i] ?? "currentColor",
					anchor: mark.anchor ?? "middle",
					opacity: opacity * (dims[i] ?? 1)
				}];
			});
		}
		case "cell": {
			const x = requireScale(context.x, path, "x"), y = requireScale(context.y, path, "y");
			if (x.axis.type !== "band" || y.axis.type !== "band") fail(path, "a cell mark needs band x and y axes");
			const xs = read(rows, mark.x, `${path}.x`), ys = read(rows, mark.y, `${path}.y`);
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
			const values = mark.fill === void 0 || isConstant(mark.fill) ? rows.map(() => 0) : read(rows, mark.fill, `${path}.fill`);
			return rows.flatMap((_, i) => {
				const cx = x.start(xs[i] ?? null), cy = y.start(ys[i] ?? null);
				if (cx === void 0 || cy === void 0 || values[i] === null) return [];
				return [{
					kind: "rect",
					key: keys[i] ?? `${index}:${i}`,
					x: cx,
					y: cy,
					width: x.bandwidth,
					height: y.bandwidth,
					fill: fills[i] ?? "currentColor",
					stroke: strokes[i] ?? "none",
					opacity: opacity * (dims[i] ?? 1),
					...withTitle(titles[i])
				}];
			});
		}
	}
}
/** Marks that fill their panel, whatever the plot's coordinates. */
const PANEL_MARKS = new Set([
	"arc",
	"tree",
	"pack",
	"chord",
	"arc-diagram",
	"force",
	"treemap",
	"sunburst",
	"sankey",
	"parallel"
]);
function validateSpec(spec) {
	const coordinates = spec.coordinates ?? "cartesian";
	if (coordinates !== "cartesian" && coordinates !== "polar") fail("coordinates", `unknown coordinates "${String(coordinates)}"; expected cartesian or polar`);
	validateProjection(spec);
	if (!(Number.isFinite(spec.width) && spec.width > 0)) fail("width", "must be finite and positive");
	if (!(Number.isFinite(spec.height) && spec.height > 0)) fail("height", "must be finite and positive");
	if (!Array.isArray(spec.marks) || spec.marks.length === 0) fail("marks", "a plot needs at least one mark");
	spec.marks.forEach((mark, i) => {
		if ((mark.mark === "geo" || mark.mark === "graticule") && spec.projection === void 0) fail(`marks[${i}]`, `a ${mark.mark} mark needs the plot to have a projection`);
	});
	spec.marks.forEach((mark, i) => validateMark(mark, `marks[${i}]`));
}
function markRows(spec, mark, path) {
	if (mark.mark === "geo") return geoRows(mark);
	if (mark.data !== void 0) return dataOf(mark.data, `${path}.data`);
	if (!(mark.mark === "parallel" || MARKS[mark.mark].channels.some((name) => fieldOf(channelOf(mark, name)) !== void 0) || mark.highlight !== void 0)) return [{}];
	if (spec.data === void 0) return fail(`${path}.data`, "no data: give the mark or the plot rows");
	return dataOf(spec.data, "data");
}
/** Data as given: an array of rows, or a column table. */
function dataOf(data, path) {
	if (Array.isArray(data) || isColumnTable(data)) return data;
	return fail(path, "must be an array of rows or a column table");
}
function compilePlot(spec) {
	validateSpec(spec);
	const base = spec.marks.map((mark, index) => {
		const path = `marks[${index}]`;
		return {
			mark,
			index,
			path,
			rows: markRows(spec, mark, path)
		};
	});
	const cells = facetCells(spec, base.map((m) => m.rows));
	const perFacet = cells.map((cell) => base.map(({ mark, index, path, rows }) => {
		const facetRows = inFacet(inFacet(rows, spec.facet?.x, cell.fx), spec.facet?.y, cell.fy);
		const initial = {
			mark,
			index,
			path,
			source: facetRows,
			rows: facetRows,
			channels: {},
			replaced: false,
			labels: {}
		};
		const start = mark.mark === "dot" && mark.dense === true && facetRows !== rows ? {
			...initial,
			origin: originOf(rows, facetRows)
		} : initial;
		const steps = transformsOf(mark);
		const many = Array.isArray("transform" in mark ? mark.transform : void 0);
		return derive(steps.reduce((state, step, i) => {
			const result = applyTransform(mark, step, rowsOf(state.rows), `${path}.transform${many ? `[${i}]` : ""}`, cell.bounds.width, channel(state, "x"), channel(state, "y"));
			const band = result.band ?? state.band;
			const next = {
				...state,
				rows: result.rows,
				channels: {
					...state.channels,
					x: result.x,
					y: result.y
				}
			};
			return band === void 0 ? next : {
				...next,
				band
			};
		}, start), spec);
	}));
	const all = perFacet.flat();
	const projected = spec.projection !== void 0;
	const xInfo = projected ? null : resolveScale(all, "x", spec.x);
	const yInfo = projected ? null : resolveScale(all, "y", spec.y);
	const color = resolveColor(all, spec.color);
	const symbol = resolveSymbol(all, spec);
	const size = resolveSize(all, spec);
	const facets = cells.map((cell, f) => {
		const frame = spec.coordinates === "polar" ? polarFrame(cell.bounds, spec) : null;
		const polar = frame === null ? null : polarScales(xInfo, yInfo, frame);
		const x = polar !== null ? polar.x : xInfo === null ? null : buildScale(xInfo, "x", cell.bounds, spec);
		const y = polar !== null ? polar.y : yInfo === null ? null : buildScale(yInfo, "y", cell.bounds, spec);
		const context = {
			x,
			y,
			color,
			symbol,
			size,
			bounds: cell.bounds
		};
		const project = fitProjection(spec, cell.bounds);
		const drawn = (p) => {
			const { mark } = p;
			const reader = (name) => channel(p, name);
			if (PANEL_MARKS.has(mark.mark)) return markGraphics(p, context);
			if (project !== null) {
				if (mark.mark === "geo") return geoGraphics(mark, rowsOf(p.rows), p.path, p.index, context, project);
				if (mark.mark === "graticule") return graticuleGraphics(mark, p.path, p.index, context, project);
				return projectedGraphics(mark, rowsOf(p.rows), p.path, p.index, context, project, reader);
			}
			if (frame !== null) return polarGraphics(mark, rowsOf(p.rows), p.path, p.index, context, frame, reader);
			return markGraphics(p, context);
		};
		const marks = (perFacet[f] ?? []).map((p) => ({
			mark: p.mark.mark,
			index: p.index,
			graphics: drawn(p)
		}));
		return {
			key: cell.key,
			label: cell.label,
			plot: cell.bounds,
			x: polar === null ? x?.axis ?? null : null,
			y: polar === null ? y?.axis ?? null : null,
			polar: polar?.geometry ?? null,
			marks
		};
	});
	return {
		width: spec.width,
		height: spec.height,
		title: spec.title ?? "",
		description: spec.description ?? "",
		facets,
		legends: legendsOf(color, symbol),
		clip: spec.clip ?? false
	};
}
//#endregion
export { compilePlot as t };
