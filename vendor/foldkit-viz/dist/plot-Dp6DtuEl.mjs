import { binThresholds } from "./math/bin.mjs";
import { rectBinEdges } from "./math/bin2d.mjs";
import { A as rowsOf, c as fieldOf, k as isColumnTable, o as channelOf, p as isNumber$2, s as fail$2, u as highlightMatcher, w as columnTable } from "./format-Cttn5eev.mjs";
import { i as seriesField, t as binDescriptor } from "./marks-rect-BRW2Ucbm.mjs";
import { t as compilePlot } from "./compile-Bb4riQ9I.mjs";
//#region src/plot/append.ts
/**
* Streaming appends: data that arrives in chunks, such as a DuckDB result read
* a chunk at a time, plotted as it grows. A column store holds the chunks
* without copying what it already holds; appendPoints adds a chunk's dense
* points to compiled geometry without recompiling the rows before it.
*/
const fail$1 = (message) => {
	throw new RangeError(message);
};
const isNumber$1 = (value) => typeof value === "number";
const isTyped = (column) => !Array.isArray(column);
/**
* A column table that grows chunk by chunk. Numeric columns live in buffers
* that double, so an append copies only the chunk; each table is a view of the
* rows so far, which later appends leave unchanged. In a numeric column a null
* becomes NaN, as duckdbColumns gives.
*/
function columnStore() {
	let names;
	const growing = /* @__PURE__ */ new Map();
	let length = 0;
	let current = columnTable({});
	const room = (column, needed) => {
		if (column.values.length >= needed) return;
		const bigger = new Float64Array(Math.max(needed, column.values.length * 2, 1024));
		bigger.set(column.values.subarray(0, length));
		column.values = bigger;
	};
	const append = (chunk) => {
		const table = isColumnTable(chunk) ? chunk : fromRows(chunk);
		const chunkNames = Object.keys(table.columns);
		if (names === void 0) {
			names = chunkNames;
			for (const name of names) {
				const column = table.columns[name];
				growing.set(name, column !== void 0 && isTyped(column) ? {
					kind: "numbers",
					values: new Float64Array(0)
				} : {
					kind: "values",
					values: []
				});
			}
		} else if (chunkNames.length !== names.length || chunkNames.some((name, i) => name !== names?.[i])) fail$1(`append: the chunk has columns ${chunkNames.join(", ")}; the store has ${names.join(", ")}`);
		const end = length + table.length;
		for (const name of names) {
			const column = table.columns[name] ?? [];
			const into = growing.get(name);
			if (into === void 0) continue;
			if (into.kind === "numbers") {
				room(into, end);
				if (isTyped(column)) into.values.set(column, length);
				else for (let i = 0; i < table.length; i += 1) {
					const value = column[i] ?? null;
					into.values[length + i] = isNumber$1(value) ? value : NaN;
				}
			} else for (let i = 0; i < table.length; i += 1) into.values.push(column[i] ?? null);
		}
		length = end;
		current = columnTable(Object.fromEntries([...growing].map(([name, column]) => [name, column.kind === "numbers" ? column.values.subarray(0, length) : column.values.slice(0, length)])));
		return current;
	};
	return {
		append,
		table: () => current
	};
}
const fromRows = (rows) => {
	const list = rowsOf(rows);
	const names = [...new Set(list.flatMap((row) => Object.keys(row)))];
	return columnTable(Object.fromEntries(names.map((name) => [name, list.map((row) => row[name] ?? null)])));
};
/** Why a spec cannot append: a scale a chunk could change, or a mark that needs every row. */
function refusal(spec) {
	if (spec.facet !== void 0) return "appendPoints: facets come from the data; recompile instead";
	const bad = spec.marks.findIndex((mark) => mark.mark !== "dot" || mark.dense !== true);
	if (bad >= 0) return `appendPoints: marks[${bad}] is a ${spec.marks[bad]?.mark} mark; only dense dot marks append`;
	const localData = spec.marks.findIndex((mark) => mark.data !== void 0);
	if (localData >= 0) return `appendPoints: marks[${localData}].data overrides the streamed data; recompile instead`;
	for (const axis of ["x", "y"]) if (spec[axis]?.domain === void 0) return `appendPoints: ${axis} needs a fixed domain, or a new chunk could move every point; recompile instead`;
	const fieldOf = (channel) => typeof channel === "string";
	const dots = spec.marks.flatMap((mark) => mark.mark === "dot" ? [mark] : []);
	if (dots.some((mark) => fieldOf(mark.fill) || fieldOf(mark.stroke)) && spec.color?.domain === void 0) return "appendPoints: color needs a fixed domain, or a new chunk could recolour every point; recompile instead";
	if (dots.some((mark) => fieldOf(mark.r))) return "appendPoints: r from a field scales with the data, so a new chunk could resize every point; recompile instead";
}
/** Two packed graphics as one: the chunk's colours mapped into the merged palette, its rows offset. */
function merged(before, chunk, rowOffset) {
	if (before === void 0) {
		const { dimmed: _dimmed, ...plain } = chunk;
		return {
			...plain,
			rows: chunk.rows.map((row) => row + rowOffset)
		};
	}
	const palette = [...before.palette];
	const remap = chunk.palette.map((colour) => {
		const at = palette.indexOf(colour);
		if (at >= 0) return at;
		palette.push(colour);
		return palette.length - 1;
	});
	const count = before.count + chunk.count;
	const concat = (make, a, b) => {
		const out = make(count);
		out.set(a, 0);
		out.set(b, before.count);
		return out;
	};
	const paint = new Uint16Array(count);
	paint.set(before.paint, 0);
	for (let i = 0; i < chunk.count; i += 1) paint[before.count + i] = remap[chunk.paint[i] ?? 0] ?? 0;
	const rows = new Uint32Array(count);
	rows.set(before.rows, 0);
	for (let i = 0; i < chunk.count; i += 1) rows[before.count + i] = (chunk.rows[i] ?? 0) + rowOffset;
	const radiusOf = (g) => g.radius instanceof Float64Array ? g.radius : new Float64Array(g.count).fill(g.radius);
	const radius = !(before.radius instanceof Float64Array) && !(chunk.radius instanceof Float64Array) && before.radius === chunk.radius ? before.radius : concat((n) => new Float64Array(n), radiusOf(before), radiusOf(chunk));
	const { dimmed: _dimmed, ...plain } = before;
	return {
		...plain,
		count,
		xs: concat((n) => new Float64Array(n), before.xs, chunk.xs),
		ys: concat((n) => new Float64Array(n), before.ys, chunk.ys),
		radius,
		palette,
		paint,
		rows
	};
}
/**
* Geometry with a chunk of rows appended to its dense dot marks, compiling
* only the chunk: for data that streams in. The spec must be the one the
* geometry was compiled from (its data is ignored) with nothing a chunk could
* change: fixed x and y domains, a fixed colour domain when colour is mapped,
* no mapped radius or facets, and dense dot marks without mark-local data. Anything else is refused, to
* be recompiled. `rowOffset` is how many rows came before the chunk, so each
* point's row indexes the whole data. A highlight is dropped: restyle the new
* geometry with highlightPoints.
*/
function appendPoints(geometry, spec, chunk, options) {
	const refused = refusal(spec);
	if (refused !== void 0) fail$1(refused);
	const added = compilePlot({
		...spec,
		data: chunk
	});
	const facets = geometry.facets.map((facet, f) => ({
		...facet,
		marks: facet.marks.map((mark, m) => {
			const incoming = added.facets[f]?.marks[m]?.graphics.find((g) => g.kind === "points");
			if (incoming === void 0) return mark;
			const before = mark.graphics.find((g) => g.kind === "points");
			const others = mark.graphics.filter((g) => g.kind !== "points");
			return {
				...mark,
				graphics: [...others, merged(before, incoming, options.rowOffset)]
			};
		})
	}));
	return {
		...geometry,
		facets
	};
}
//#endregion
//#region src/plot/pushdown.ts
const fail = (message) => {
	throw new RangeError(message);
};
/**
* A finite number, portably: DuckDB has isfinite but Polars SQL does not. A
* range test excludes nulls and infinities, and NaN, which compares false.
*/
const finite = (field) => `${field} > CAST('-Infinity' AS DOUBLE) AND ${field} < CAST('Infinity' AS DOUBLE)`;
/** A quoted SQL identifier: a field name cannot change the query. */
const quote = (name) => `"${name.replaceAll("\"", "\"\"")}"`;
/** A number as an exact SQL double: a bare decimal literal would be a DECIMAL in DuckDB. */
const double = (value) => `CAST(${String(value)} AS DOUBLE)`;
const isNumber = (value) => typeof value === "number";
/** Two-dimensional bins take a count of bins per side. */
const isCount = (thresholds) => typeof thresholds === "number";
const CHANNELS = [
	"x",
	"y",
	"x0",
	"y0",
	"x1",
	"y1",
	"x2",
	"y2",
	"r",
	"fill",
	"stroke",
	"text",
	"title",
	"path",
	"value",
	"source",
	"target",
	"symbol"
];
/** Marks whose fields are all channels, so pulling those columns is enough. */
const PLAIN_MARKS = new Set([
	"dot",
	"line",
	"area",
	"bar",
	"rect",
	"rule",
	"text",
	"cell",
	"box",
	"violin",
	"density",
	"link",
	"arc"
]);
/** A binned rect the engine can count: its carried fields are only the field it groups by. */
function pushable(mark) {
	if (mark.mark !== "rect" || mark.transform === void 0 || mark.data !== void 0) return false;
	const series = seriesField(mark);
	const carried = [
		mark.z,
		fieldOf(mark.fill),
		fieldOf(mark.stroke)
	].filter((f) => f !== void 0);
	return mark.y !== void 0 ? true : carried.every((field) => field === series);
}
/** The columns a mark reads, or every column when its fields are not all channels. */
function columnsOf(mark) {
	if (!PLAIN_MARKS.has(mark.mark)) return "all";
	const fields = /* @__PURE__ */ new Set();
	for (const name of CHANNELS) {
		const field = fieldOf(channelOf(mark, name));
		if (field !== void 0) fields.add(field);
	}
	if ("z" in mark && mark.z !== void 0) fields.add(mark.z);
	if ("highlight" in mark && mark.highlight !== void 0) fields.add(mark.highlight.field);
	if (mark.mark === "rect" && mark.prebinned !== void 0) {
		fields.add(mark.prebinned.value);
		if (mark.prebinned.series !== void 0) fields.add(mark.prebinned.series);
	}
	if (fields.size > 0 && mark.key !== void 0) fields.add(mark.key);
	return [...fields];
}
/** The finite extent of a column, or none. */
async function extentOf(source, field) {
	const f = quote(field);
	const result = await source.query(`SELECT min(${f}) AS lo, max(${f}) AS hi FROM ${source.from} WHERE ${finite(f)}`);
	const lo = result.columns.lo?.[0] ?? null, hi = result.columns.hi?.[0] ?? null;
	return isNumber(lo) && isNumber(hi) && Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : void 0;
}
/** A one-dimensional histogram's rows, as binRows writes them. */
async function histogram(mark, source) {
	const x = fieldOf(mark.x) ?? fail("pushdown: a binned rect mark needs an x field");
	const transform = mark.transform;
	transform.reduce;
	const domain = transform.domain ?? await extentOf(source, x);
	if (domain === void 0) return [];
	const thresholds = binThresholds(domain, transform.thresholds ?? 20);
	const edges = thresholds.length + 1;
	const series = seriesField(mark);
	const f = quote(x);
	const key = series === void 0 ? "NULL" : quote(series);
	const bucket = thresholds.length === 0 ? "0" : thresholds.map((t) => `(CASE WHEN ${f} >= ${double(t)} THEN 1 ELSE 0 END)`).join(" + ");
	const order = await source.query(`SELECT s, min(n) AS first, count(*) AS total FROM (SELECT ${key} AS s, row_number() OVER () AS n FROM ${source.from}) GROUP BY s ORDER BY first`);
	const counts = await source.query(`SELECT ${key} AS s, ${bucket} AS b, count(*) AS c FROM ${source.from} WHERE ${finite(f)} AND ${f} >= ${double(domain[0])} AND ${f} <= ${double(domain[1])} GROUP BY s, b`);
	const tally = /* @__PURE__ */ new Map();
	const keyOf = (value) => series === void 0 ? "all" : String(value ?? "");
	for (const row of rowsOf(counts)) tally.set(`${keyOf(row.s ?? null)}\u0000${Number(row.b)}`, Number(row.c));
	const out = [];
	for (const group of rowsOf(order)) {
		const value = group.s ?? null;
		const total = Number(group.total);
		for (let b = 0; b < edges; b += 1) {
			const count = tally.get(`${keyOf(value)}\u0000${b}`) ?? 0;
			const row = {
				x1: b === 0 ? domain[0] : thresholds[b - 1] ?? domain[0],
				x2: b === edges - 1 ? domain[1] : thresholds[b] ?? domain[1],
				count,
				proportion: total === 0 ? 0 : count / total
			};
			out.push(series === void 0 ? row : {
				[series]: value,
				...row
			});
		}
	}
	return out;
}
/** A two-dimensional histogram's non-empty cells, as binRows writes them. */
async function grid(mark, source) {
	const x = fieldOf(mark.x) ?? fail("pushdown: a binned rect mark needs an x field");
	const y = fieldOf(mark.y) ?? fail("pushdown: a two-dimensional bin needs a y field");
	const xSpan = mark.transform.domain ?? await extentOf(source, x), ySpan = await extentOf(source, y);
	if (xSpan === void 0 || ySpan === void 0) return [];
	const widen = (span) => span[0] < span[1] ? span : [span[0] - .5, span[1] + .5];
	const xDomain = widen(xSpan), yDomain = widen(ySpan);
	const count = isCount(mark.transform.thresholds) ? mark.transform.thresholds : 20;
	const index = (field, [lo, hi]) => `CASE WHEN ${quote(field)} = ${double(hi)} THEN ${count - 1} ELSE CAST(floor((${quote(field)} - ${double(lo)}) / (${double(hi)} - ${double(lo)}) * ${count}) AS INTEGER) END`;
	const inside = (field, [lo, hi]) => `${finite(quote(field))} AND ${quote(field)} >= ${double(lo)} AND ${quote(field)} <= ${double(hi)}`;
	const cells = await source.query(`SELECT ${index(x, xDomain)} AS i, ${index(y, yDomain)} AS j, count(*) AS c FROM ${source.from} WHERE ${inside(x, xDomain)} AND ${inside(y, yDomain)} GROUP BY i, j ORDER BY i, j`);
	const edges = rectBinEdges({
		xDomain,
		yDomain,
		xCount: count,
		yCount: count
	});
	return rowsOf(cells).map((cell) => {
		const { x0, x1, y0, y1 } = edges(Number(cell.i), Number(cell.j));
		return {
			x1: x0,
			x2: x1,
			y1: y0,
			y2: y1,
			count: Number(cell.c)
		};
	});
}
/** The label compiling every row would give an axis: its one field, or none. */
function labelOf(spec, axis) {
	const fields = /* @__PURE__ */ new Set();
	for (const mark of spec.marks) {
		if (mark.mark === "rect" && mark.transform !== void 0) {
			const reduce = mark.transform.reduce ?? "count";
			const field = axis === "x" ? fieldOf(mark.x) : mark.y === void 0 ? reduce : fieldOf(mark.y);
			if (field !== void 0) fields.add(field);
			continue;
		}
		const field = fieldOf(channelOf(mark, axis));
		if (field !== void 0) fields.add(field);
	}
	return fields.size === 1 ? [...fields][0] ?? "" : "";
}
/**
* The spec with its data drawn from a SQL engine: each binned rect mark's bins
* counted there, and every other mark's columns pulled. A spec that already
* has data is returned as it is. Faceted specs are refused: facets need every
* mark's rows.
*/
async function pushdown(spec, source) {
	if (spec.data !== void 0) return spec;
	if (spec.facet !== void 0) fail("pushdown: facets need every row; query the data and compile it");
	const marks = await Promise.all(spec.marks.map(async (mark) => {
		if (mark.data !== void 0) return mark;
		if (pushable(mark)) {
			const two = mark.y !== void 0;
			const rows = two ? await grid(mark, source) : await histogram(mark, source);
			const { x: _x, y: _y, transform, ...rest } = mark;
			const prebinned = binDescriptor(mark);
			return two ? {
				...rest,
				data: rows,
				x1: "x1",
				x2: "x2",
				y1: "y1",
				y2: "y2",
				prebinned
			} : {
				...rest,
				data: rows,
				x1: "x1",
				x2: "x2",
				y2: transform.reduce ?? "count",
				prebinned
			};
		}
		const columns = columnsOf(mark);
		if (columns.length === 0) return mark;
		const list = columns === "all" ? "*" : columns.map(quote).join(", ");
		return {
			...mark,
			data: await source.query(`SELECT ${list} FROM ${source.from}`)
		};
	}));
	return {
		...spec,
		x: {
			...spec.x,
			label: spec.x?.label ?? labelOf(spec, "x")
		},
		y: {
			...spec.y,
			label: spec.y?.label ?? labelOf(spec, "y")
		},
		marks
	};
}
//#endregion
//#region src/plot/shared-scales.ts
const positionProperties = [
	"type",
	"domain",
	"zero",
	"base",
	"constant",
	"exponent",
	"padding",
	"zone"
];
const colorProperties = [
	"type",
	"domain",
	"scheme",
	"range"
];
const sameValue = (a, b) => a === b || Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => value === b[i]);
function applyScale(axis, local, shared, properties) {
	const applied = { ...local };
	for (const property of properties) {
		const value = local[property];
		const sharedValue = shared[property];
		if (value !== void 0 && !sameValue(value, sharedValue)) fail$2(`${axis}.${property}`, "conflicts with the shared scale");
		if (sharedValue !== void 0) applied[property] = sharedValue;
	}
	return applied;
}
/** Apply explicit scales to independent plots. A conflicting local setting reports its spec path. */
const sharePlotScales = (scales) => (spec) => {
	const view = { ...spec };
	if (scales.x !== void 0) view.x = applyScale("x", spec.x ?? {}, scales.x, positionProperties);
	if (scales.y !== void 0) view.y = applyScale("y", spec.y ?? {}, scales.y, positionProperties);
	if (scales.color !== void 0) view.color = applyScale("color", spec.color ?? {}, scales.color, colorProperties);
	return view;
};
//#endregion
//#region src/plot/interaction.ts
/** A pointer's client position as plot pixels, through the element's rendered size. */
function pointerToPlot(client, rect, geometry) {
	const sx = rect.width > 0 ? geometry.width / rect.width : 1;
	const sy = rect.height > 0 ? geometry.height / rect.height : 1;
	return {
		x: (client.x - rect.left) * sx,
		y: (client.y - rect.top) * sy
	};
}
const symlog = (v, c) => Math.sign(v) * Math.log1p(Math.abs(v / c));
const unsymlog = (u, c) => Math.sign(u) * c * Math.expm1(Math.abs(u));
const power = (v, e) => Math.sign(v) * Math.abs(v) ** e;
/** The data value at a pixel on an axis, or undefined off a band. */
function invertAxis(axis, pixel) {
	const [r0, r1] = axis.range;
	if (axis.type === "band") {
		const step = axis.ticks.length > 1 ? Math.abs((axis.ticks[1]?.position ?? 0) - (axis.ticks[0]?.position ?? 0)) : Math.abs(r1 - r0);
		let best;
		let distance = step / 2;
		for (const tick of axis.ticks) {
			const d = Math.abs(tick.position - pixel);
			if (d <= distance) {
				distance = d;
				best = String(tick.value);
			}
		}
		return best;
	}
	const [d0, d1] = axis.domain.map(Number);
	if (d0 === void 0 || d1 === void 0 || r1 === r0) return void 0;
	const t = (pixel - r0) / (r1 - r0);
	switch (axis.type) {
		case "log": return d0 * (d1 / d0) ** t;
		case "symlog": {
			const c = axis.constant ?? 1;
			return unsymlog(symlog(d0, c) + t * (symlog(d1, c) - symlog(d0, c)), c);
		}
		case "pow": {
			const e = axis.exponent ?? 1;
			return power(power(d0, e) + t * (power(d1, e) - power(d0, e)), 1 / e);
		}
		default: return d0 + t * (d1 - d0);
	}
}
/** The facet under a plot pixel, and the data coordinates there; undefined outside every plot area. */
function invertPlot(geometry, x, y) {
	const facet = geometry.facets.find((f) => x >= f.plot.left && x <= f.plot.right && y >= f.plot.top && y <= f.plot.bottom);
	if (facet === void 0) return void 0;
	return {
		facet,
		x: facet.x === null ? void 0 : invertAxis(facet.x, x),
		y: facet.y === null ? void 0 : invertAxis(facet.y, y)
	};
}
const CELL = 16;
/**
* Indexes every dot, packed point and rectangle centre on a uniform grid of
* 16-pixel cells, in linear time and typed arrays, so a million points index
* in a fraction of a second and a query reads only nearby cells.
*/
/** A dot drawn as a symbol: a path translated to its point. */
const isSymbolPath = (g) => g.kind === "path" && g.translate !== void 0;
const centreOf = (g) => {
	switch (g.kind) {
		case "circle": return [g.cx, g.cy];
		case "rect": return [g.x + g.width / 2, g.y + g.height / 2];
		case "path": return g.translate ?? [0, 0];
		default: return [0, 0];
	}
};
const containsCentre = (facet, x, y) => x >= facet.plot.left && x <= facet.plot.right && y >= facet.plot.top && y <= facet.plot.bottom;
/** Keyboard and pointer targets for ordinary dots and rectangles with numeric x coordinates. */
function plotTargets(geometry, options) {
	const facet = options.facet === void 0 ? geometry.facets[0] : geometry.facets.find((candidate) => candidate.key === options.facet);
	if (facet === void 0 || facet.x === null || facet.x.type === "band") return [];
	const xAxis = facet.x;
	const mark = facet.marks.find((candidate) => candidate.index === options.mark);
	const inset = options.inset ?? 0;
	const numericAt = (axis, pixel) => {
		const value = axis === null ? void 0 : invertAxis(axis, pixel);
		return isNumber$2(value) && Number.isFinite(value) ? Number(value.toPrecision(15)) : void 0;
	};
	const targets = (mark?.graphics ?? []).flatMap((g, graphic) => {
		const isBar = g.kind === "rect";
		if (!isBar && g.kind !== "circle" && !(mark?.mark === "dot" && isSymbolPath(g))) return [];
		const [cx, cy] = centreOf(g);
		if (geometry.clip && !containsCentre(facet, cx, cy)) return [];
		const left = isBar ? g.x - inset : cx;
		const right = isBar ? g.x + g.width + inset : cx;
		const bin = isBar ? g.bin : void 0;
		const start = bin?.x[0] ?? numericAt(xAxis, left);
		const end = bin?.x[1] ?? numericAt(xAxis, right);
		if (start === void 0 || end === void 0) return [];
		return [{
			facet: facet.key,
			mark: options.mark,
			graphic,
			key: g.key,
			title: g.title ?? g.key,
			cx,
			cy,
			left,
			right,
			domain: [Math.min(start, end), Math.max(start, end)],
			value: bin !== void 0 && bin.y === void 0 ? bin.value : numericAt(facet.y, isBar ? g.y : cy),
			includeEnd: !isBar,
			isBar
		}];
	});
	const lastEdge = options.finalIntervalClosed ? targets.reduce((end, target) => target.isBar ? Math.max(end, target.domain[1]) : end, -Infinity) : -Infinity;
	return targets.map((target) => target.isBar && target.domain[1] === lastEdge ? {
		...target,
		includeEnd: true
	} : target).sort((a, b) => a.cx - b.cx);
}
function indexPlot(geometry) {
	const owners = [];
	let total = 0;
	for (const facet of geometry.facets) for (const mark of facet.marks) for (const g of mark.graphics) if (g.kind === "points") total += g.count;
	else if (g.kind === "circle" || g.kind === "rect" || mark.mark === "dot" && isSymbolPath(g)) total += 1;
	const xs = new Float64Array(total), ys = new Float64Array(total), owner = new Uint32Array(total), row = new Int32Array(total);
	let n = 0;
	for (const facet of geometry.facets) for (const mark of facet.marks) for (const g of mark.graphics) if (g.kind === "points") {
		const id = owners.push({
			facet: facet.key,
			mark: mark.index,
			key: g.key,
			dense: true
		}) - 1;
		for (let i = 0; i < g.count; i += 1) {
			const px = g.xs[i] ?? 0, py = g.ys[i] ?? 0;
			if (geometry.clip && !containsCentre(facet, px, py)) continue;
			xs[n] = g.xs[i] ?? 0;
			ys[n] = g.ys[i] ?? 0;
			owner[n] = id;
			row[n] = g.rows[i] ?? -1;
			n += 1;
		}
	} else if (g.kind === "circle" || g.kind === "rect" || mark.mark === "dot" && isSymbolPath(g)) {
		const id = owners.push({
			facet: facet.key,
			mark: mark.index,
			key: g.key,
			dense: false
		}) - 1;
		const [cx, cy] = centreOf(g);
		if (geometry.clip && !containsCentre(facet, cx, cy)) continue;
		xs[n] = cx;
		ys[n] = cy;
		owner[n] = id;
		row[n] = -1;
		n += 1;
	}
	const columns = Math.max(1, Math.ceil(geometry.width / CELL) + 1);
	const rows = Math.max(1, Math.ceil(geometry.height / CELL) + 1);
	const columnOf = (x) => Math.min(columns - 1, Math.max(0, Math.floor(x / CELL)));
	const rowOf = (y) => Math.min(rows - 1, Math.max(0, Math.floor(y / CELL)));
	const cellOf = (x, y) => rowOf(y) * columns + columnOf(x);
	const cells = new Uint32Array(n);
	const cellStart = new Uint32Array(columns * rows + 1);
	for (let i = 0; i < n; i += 1) {
		const c = cellOf(xs[i] ?? 0, ys[i] ?? 0);
		cells[i] = c;
		cellStart[c + 1] = (cellStart[c + 1] ?? 0) + 1;
	}
	for (let c = 0; c < columns * rows; c += 1) cellStart[c + 1] = (cellStart[c + 1] ?? 0) + (cellStart[c] ?? 0);
	const order = new Uint32Array(n);
	const fill = cellStart.slice(0, columns * rows);
	for (let i = 0; i < n; i += 1) {
		const c = cells[i] ?? 0;
		order[fill[c] ?? 0] = i;
		fill[c] = (fill[c] ?? 0) + 1;
	}
	const nearest = (x, y, radius = 24) => {
		let best = -1;
		let bestDistance = radius * radius;
		const c0 = columnOf(x - radius), c1 = columnOf(x + radius);
		const r0 = rowOf(y - radius), r1 = rowOf(y + radius);
		for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) {
			const cell = r * columns + c;
			for (let k = cellStart[cell] ?? 0; k < (cellStart[cell + 1] ?? 0); k += 1) {
				const i = order[k] ?? 0;
				const dx = (xs[i] ?? 0) - x, dy = (ys[i] ?? 0) - y;
				const d = dx * dx + dy * dy;
				if (d <= bestDistance) {
					bestDistance = d;
					best = i;
				}
			}
		}
		if (best < 0) return void 0;
		const o = owners[owner[best] ?? 0];
		if (o === void 0) return void 0;
		return {
			facet: o.facet,
			mark: o.mark,
			key: o.key,
			row: o.dense ? row[best] : void 0,
			x: xs[best] ?? 0,
			y: ys[best] ?? 0,
			distance: Math.sqrt(bestDistance)
		};
	};
	return {
		size: n,
		nearest
	};
}
/**
* Restyles a dense dot mark for a new highlight without recompiling: the
* geometry comes back with that mark's dimmed flags recomputed from `data`,
* the rows it was compiled from. Positions, palette and row indices are
* shared with the input, so a PlotIndex built from it stays valid, and every
* other mark is returned as it was. Recompile to restyle any other mark.
*/
function highlightPoints(geometry, markIndex, data, highlight) {
	const path = `marks[${markIndex}]`;
	const field = highlight?.field ?? "";
	const missing = isColumnTable(data) ? data.length > 0 && data.columns[field] === void 0 : data.length > 0 && !data.some((row) => Object.hasOwn(row, field));
	if (highlight !== void 0 && missing) fail$2(`${path}.highlight.field`, `field "${highlight.field}" is missing from the data`);
	const matches = highlight === void 0 ? void 0 : highlightMatcher(highlight);
	const column = isColumnTable(data) ? data.columns[field] : void 0;
	const valueAt = (row) => isColumnTable(data) ? column?.[row] ?? null : data[row]?.[field] ?? null;
	let restyled = 0;
	const restyle = (g) => {
		if (g.kind !== "points") return g;
		restyled += 1;
		if (matches === void 0) {
			const { dimmed, ...plain } = g;
			return dimmed === void 0 ? g : plain;
		}
		const dimmed = new Uint8Array(g.count);
		for (let i = 0; i < g.count; i += 1) dimmed[i] = matches(valueAt(g.rows[i] ?? 0)) ? 0 : 1;
		return {
			...g,
			dimmed
		};
	};
	const facets = geometry.facets.map((facet) => ({
		...facet,
		marks: facet.marks.map((mark) => mark.index === markIndex ? {
			...mark,
			graphics: mark.graphics.map(restyle)
		} : mark)
	}));
	if (restyled === 0) fail$2(path, "highlightPoints restyles dense dot marks only");
	return {
		...geometry,
		facets
	};
}
//#endregion
export { plotTargets as a, pushdown as c, invertPlot as i, appendPoints as l, indexPlot as n, pointerToPlot as o, invertAxis as r, sharePlotScales as s, highlightPoints as t, columnStore as u };
