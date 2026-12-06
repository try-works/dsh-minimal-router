//#region src/plot/columns.ts
/**
* Column tables: data as named columns of equal length, as Polars, DuckDB and
* Arrow hold it. The grammar reads a channel's column directly, and builds row
* objects only for the paths that need them (see rowsOf).
*
* A table is immutable, as rows are: what is derived from it (row objects,
* plain copies of typed columns) is kept per table. To plot changed data, make a
* new table; `columnTable` wraps existing arrays without copying them.
*/
const fail$1 = (message) => {
	throw new RangeError(message);
};
const isColumnTable = (data) => typeof data === "object" && data !== null && !Array.isArray(data) && "columns" in data && "length" in data;
/** A column table from named columns, which must all have the same length. */
function columnTable(columns) {
	const entries = Object.entries(columns);
	const [first] = entries;
	for (const [name, column] of entries) if (first !== void 0 && column.length !== first[1].length) fail$1(`column "${name}" has ${column.length} values; "${first[0]}" has ${first[1].length}`);
	return {
		length: first?.[1].length ?? 0,
		columns
	};
}
const materialised = /* @__PURE__ */ new WeakMap();
/**
* Data as row objects. A column table builds them once and keeps them, for the
* paths that work on rows: facets, transforms, keys and titles, the marks that
* read whole records, and apps that look a row up.
*/
function rowsOf(rows) {
	if (!isColumnTable(rows)) return rows;
	const kept = materialised.get(rows);
	if (kept !== void 0) return kept;
	const names = Object.keys(rows.columns);
	const columns = names.map((name) => rows.columns[name]);
	const built = Array.from({ length: rows.length }, (_, i) => Object.fromEntries(names.map((name, c) => [name, columns[c]?.[i] ?? null])));
	materialised.set(rows, built);
	return built;
}
const plain = /* @__PURE__ */ new WeakMap();
/**
* A typed column as a plain array, copied by loop (Array.from is several times
* slower) and kept for the table, so one compile copies each column once.
*/
function plainOf(table, field, column) {
	if (Array.isArray(column)) return column;
	const copies = plain.get(table) ?? /* @__PURE__ */ new Map();
	plain.set(table, copies);
	const kept = copies.get(field);
	if (kept !== void 0) return kept;
	const copy = new Array(column.length);
	for (let i = 0; i < column.length; i += 1) copy[i] = column[i] ?? null;
	copies.set(field, copy);
	return copy;
}
/**
* A field's values for every row, or undefined when the data has rows and none
* of them has the field. A typed column is copied into a plain array once.
*/
function columnOf(rows, field) {
	if (isColumnTable(rows)) {
		const column = rows.columns[field];
		if (column === void 0) return rows.length > 0 ? void 0 : [];
		return plainOf(rows, field, column);
	}
	if (rows.length > 0 && !rows.some((row) => Object.hasOwn(row, field))) return void 0;
	return rows.map((row) => row[field] ?? null);
}
/** One value per row. */
const fillRows = (rows, value) => Array.from({ length: rows.length }, () => value);
const FLOAT_ARRAYS = [
	Float64Array,
	Float32Array,
	Int32Array,
	Int16Array,
	Int8Array
];
const UNSIGNED_ARRAYS = [
	Uint32Array,
	Uint16Array,
	Uint8Array,
	Uint8ClampedArray
];
const isNumericArray = (values) => [...FLOAT_ARRAYS, ...UNSIGNED_ARRAYS].some((kind) => values instanceof kind);
/** A JSON value, as a spec holds: a number, string, boolean or null. */
const isValue = (value) => value === null || typeof value === "number" || typeof value === "string" || typeof value === "boolean";
const isBigInt = (value) => typeof value === "bigint";
function numberFromBigInt(value, field) {
	const number = Number(value);
	if (!Number.isSafeInteger(number)) return fail$1(`column "${field}" contains a BigInt outside the safe number range. Use bigIntAsText for exact values.`);
	return number;
}
/** Values as JSON values, with exactness checked before coercing a BigInt. */
const valueOf = (value, field, asText) => {
	if (isValue(value)) return value;
	if (value instanceof Date) return value.getTime();
	if (isBigInt(value)) return asText ? String(value) : numberFromBigInt(value, field);
	return value === void 0 ? null : String(value);
};
/** A column table over an Arrow table's columns, typed arrays kept as they are. */
function fromArrow(table, options = {}) {
	const columns = Object.fromEntries(table.schema.fields.map(({ name }) => {
		const asText = options.bigIntAsText?.includes(name) ?? false;
		const vector = table.getChild(name);
		const iterate = vector?.[Symbol.iterator];
		if (vector !== null && (vector.nullCount ?? 0) > 0 && iterate !== void 0) return [name, Array.from({ [Symbol.iterator]: iterate.bind(vector) }, (value) => valueOf(value, name, asText))];
		const values = vector?.toArray() ?? [];
		if (isNumericArray(values)) return [name, values];
		if (!asText && (values instanceof BigInt64Array || values instanceof BigUint64Array)) return [name, Float64Array.from(values, (value) => numberFromBigInt(value, name))];
		return [name, Array.from(values, (value) => valueOf(value, name, asText))];
	}));
	return {
		length: table.numRows,
		columns
	};
}
/** A value DuckDB's JS conversion gives for a numeric, temporal or 64-bit column. */
const isNumberLike = (value) => value === null || typeof value === "number" || isBigInt(value) || value instanceof Date;
/** A numeric column as a Float64Array: nulls become NaN, dates epoch milliseconds. */
function numericColumn(values, field) {
	const column = new Float64Array(values.length);
	for (let i = 0; i < values.length; i += 1) {
		const value = values[i] ?? null;
		column[i] = value === null ? NaN : value instanceof Date ? value.getTime() : isBigInt(value) ? numberFromBigInt(value, field) : value;
	}
	return column;
}
const isNumberLikeColumn = (values) => values.some((value) => value !== null) && values.every(isNumberLike);
/**
* A column table from DuckDB columns already converted to JS values: a whole
* result's `reader.getColumnsJS()`, or one streamed chunk's
* `chunk.convertColumns(JSDuckDBValueConverter)`. Numeric, temporal and
* safe numeric BigInt columns become Float64Arrays. Nulls are NaN and dates are
* epoch milliseconds in numeric columns. Use `bigIntAsText` for exact BigInts.
*/
function duckdbColumns(names, columns, options = {}) {
	if (names.length !== columns.length) fail$1(`${names.length} column name${names.length === 1 ? "" : "s"} for ${columns.length} columns`);
	return columnTable(Object.fromEntries(names.map((name, i) => {
		const values = columns[i] ?? [];
		const asText = options.bigIntAsText?.includes(name) ?? false;
		if (!asText && isNumberLikeColumn(values)) return [name, numericColumn(values, name)];
		return [name, values.map((value) => valueOf(value, name, asText))];
	})));
}
/** A column table over a DuckDB result read into memory, such as `await connection.runAndReadAll(sql)`. */
const fromDuckDB = (reader, options) => duckdbColumns(reader.columnNames(), reader.getColumnsJS(), options);
//#endregion
//#region src/plot/channels.ts
/**
* Shared channel reading and painting for every plot mark. The spec is the
* I/O boundary: values are parsed here with guards, not cast.
*/
/** A plot rejected an input at a known spec location. */
var PlotCompileError = class extends RangeError {
	constructor(path, detail, field) {
		super(`${path}: ${detail}`);
		this.path = path;
		this.field = field;
	}
};
const fail = (path, message) => {
	throw new PlotCompileError(path, message);
};
/** Guards for raw JSON values: the spec is the I/O boundary, parsed here. */
const isNumber = (value) => typeof value === "number";
const isText = (value) => typeof value === "string";
const isFlag = (value) => typeof value === "boolean";
const isConstant = (channel) => typeof channel === "object" && channel !== null && "value" in channel;
const fieldOf = (channel) => isText(channel) ? channel : void 0;
/** A channel's value for every row: a field's column, or a constant repeated. */
function read(rows, channel, path) {
	if (isConstant(channel)) return fillRows(rows, channel.value);
	if (!isText(channel) || channel === "") return fail(path, "must be a field name or { value }");
	const values = columnOf(rows, channel);
	if (values === void 0) throw new PlotCompileError(path, `field "${channel}" is missing from the data`, channel);
	return values;
}
const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
const ZONE_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/;
/** Interpret ISO dates, including unzoned date-times, as portable instants. */
function plotTimestamp(value) {
	if (!ISO_DATE.test(value)) return NaN;
	if (value.length === 10) return Date.parse(value);
	const dateTime = value.replace(" ", "T");
	return Date.parse(ZONE_SUFFIX.test(dateTime) ? dateTime : `${dateTime}Z`);
}
/** A value as a number on a continuous axis: numbers as they are, ISO dates as epoch ms. */
const numeric = (value) => {
	if (isNumber(value)) return value;
	if (isText(value)) return plotTimestamp(value);
	return NaN;
};
const channelOf = (mark, name) => {
	switch (name) {
		case "x": return "x" in mark ? mark.x : void 0;
		case "y": return "y" in mark ? mark.y : void 0;
		case "x0": return "x0" in mark ? mark.x0 : void 0;
		case "y0": return "y0" in mark ? mark.y0 : void 0;
		case "x1": return "x1" in mark ? mark.x1 : void 0;
		case "y1": return "y1" in mark ? mark.y1 : void 0;
		case "x2": return "x2" in mark ? mark.x2 : void 0;
		case "y2": return "y2" in mark ? mark.y2 : void 0;
		case "r": return "r" in mark ? mark.r : void 0;
		case "fill": return "fill" in mark ? mark.fill : void 0;
		case "stroke": return "stroke" in mark ? mark.stroke : void 0;
		case "text": return "text" in mark ? mark.text : void 0;
		case "title": return mark.title;
		case "path": return "path" in mark ? mark.path : void 0;
		case "value": return "value" in mark ? mark.value : void 0;
		case "source": return "source" in mark ? mark.source : void 0;
		case "target": return "target" in mark ? mark.target : void 0;
		case "symbol": return "symbol" in mark ? mark.symbol : void 0;
	}
};
const paintOf = (rows, channel, path, context, fallback) => {
	if (channel === void 0) return fillRows(rows, fallback);
	if (isConstant(channel)) return fillRows(rows, String(channel.value ?? fallback));
	const color = context.color;
	return read(rows, channel, path).map((v) => color === null ? fallback : color.paint(v));
};
const titlesOf = (rows, channel, path) => channel === void 0 ? fillRows(rows, void 0) : read(rows, channel, path).map((v) => v === null ? void 0 : String(v));
const keysOf = (rows, mark, index) => rows.map((row, i) => mark.key !== void 0 && row[mark.key] !== void 0 ? String(row[mark.key]) : `${index}:${i}`);
const withTitle = (title) => title === void 0 ? {} : { title };
function requireScale(scale, path, axis) {
	return scale ?? fail(`${path}.${axis}`, "no scale could be resolved for this axis");
}
/** [min, max] of the finite values, by loop so data of any size is safe; undefined when none. */
function spanOf(values) {
	let lo = Number.POSITIVE_INFINITY;
	let hi = Number.NEGATIVE_INFINITY;
	for (const value of values) {
		if (!Number.isFinite(value)) continue;
		if (value < lo) lo = value;
		if (value > hi) hi = value;
	}
	return lo <= hi ? [lo, hi] : void 0;
}
/** Appends by loop: spreading a data-sized array into push overflows the call stack. */
function append(target, source) {
	for (const item of source) target.push(item);
}
/** Opacity factor for rows a highlight leaves out. */
const DIMMED = .15;
/**
* Each row's opacity factor under a highlight: 1 when it matches, DIMMED when
* not. Ranges compare numbers, or ISO dates as instants, inclusively.
*/
function highlightFactors(rows, highlight, path) {
	if (highlight === void 0) return fillRows(rows, 1);
	const values = read(rows, highlight.field, `${path}.highlight.field`);
	const matches = highlightMatcher(highlight);
	return values.map((value) => matches(value) ? 1 : DIMMED);
}
/**
* Whether a value is kept by a highlight: within its range (numbers, or ISO
* dates as instants, inclusively) and among its values, when it gives them.
*/
function highlightMatcher(highlight) {
	const { range } = highlight;
	const lo = range === void 0 ? NaN : Math.min(numeric(range[0]), numeric(range[1]));
	const hi = range === void 0 ? NaN : Math.max(numeric(range[0]), numeric(range[1]));
	const allowed = highlight.values === void 0 ? void 0 : new Set(highlight.values);
	return (value) => {
		return (range === void 0 || numeric(value) >= lo && numeric(value) <= hi) && (allowed === void 0 || allowed.has(value));
	};
}
//#endregion
//#region src/plot/format.ts
const withAxisFormat = (axis, format) => format === void 0 ? axis : {
	...axis,
	format
};
/** Use the same descriptor for chart ticks, data tables and host-owned readouts. */
function plotValueFormatter(format, path = "format") {
	if (format.kind !== "dateTime" && format.digits !== void 0) {
		const { digits } = format;
		if (!(Number.isInteger(digits) && digits >= 0 && digits <= 20)) return fail(`${path}.digits`, "must be an integer from zero to twenty");
	}
	const locales = [format.locale ?? "en-US", "en-US"];
	try {
		if (format.kind === "dateTime") {
			const formatter = new Intl.DateTimeFormat(locales, {
				timeZone: format.timeZone ?? "UTC",
				dateStyle: format.dateStyle ?? (format.timeStyle === void 0 ? "medium" : void 0),
				timeStyle: format.timeStyle
			});
			return (value) => {
				const at = value === void 0 ? NaN : numeric(value);
				return Math.abs(at) <= 864e13 ? formatter.format(at) : String(value ?? "");
			};
		}
		const formatter = new Intl.NumberFormat(locales, {
			style: format.kind === "number" ? "decimal" : format.kind,
			maximumFractionDigits: format.digits,
			unit: format.kind === "unit" ? format.unit : void 0
		});
		return (value) => isNumber(value) ? formatter.format(value) : String(value ?? "");
	} catch (error) {
		if (!(error instanceof RangeError)) throw error;
		return fail(path, error.message);
	}
}
//#endregion
export { rowsOf as A, withTitle as C, fromArrow as D, fillRows as E, fromDuckDB as O, titlesOf as S, duckdbColumns as T, paintOf as _, append as a, requireScale as b, fieldOf as c, isConstant as d, isFlag as f, numeric as g, keysOf as h, PlotCompileError as i, isColumnTable as k, highlightFactors as l, isText as m, withAxisFormat as n, channelOf as o, isNumber as p, ISO_DATE as r, fail as s, plotValueFormatter as t, highlightMatcher as u, plotTimestamp as v, columnTable as w, spanOf as x, read as y };
