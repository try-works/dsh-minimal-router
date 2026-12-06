import { r as chartLayout } from "../layout-C-Vjspnw.mjs";
//#region src/chart/cells.ts
const ordered = (seen, explicit, name) => {
	const unique = [...new Set(seen)];
	if (explicit === void 0) return unique;
	if (new Set(explicit).size !== explicit.length) throw new RangeError(`Cell ${name} order must not repeat keys`);
	const known = new Set(explicit);
	if (!unique.every((key) => known.has(key))) throw new RangeError(`Every ${name} in the data must appear in the ${name} order`);
	return explicit;
};
function cellGeometry(data, accessors, config) {
	const padding = config.padding ?? .05;
	if (!Number.isFinite(padding) || padding < 0 || padding >= 1) throw new RangeError("Cell padding must be finite in [0, 1)");
	const { plot } = chartLayout(config.frame, [0, 1], [0, 1]);
	const keys = /* @__PURE__ */ new Set();
	const pairs = /* @__PURE__ */ new Set();
	const samples = data.map((datum, index) => {
		const key = accessors.key(datum, index);
		if (key === "" || keys.has(key)) throw new RangeError("Cell keys must be unique and non-empty");
		keys.add(key);
		const row = accessors.row(datum, index), column = accessors.column(datum, index);
		const pair = JSON.stringify([row, column]);
		if (pairs.has(pair)) throw new RangeError(`Duplicate cell at row ${row}, column ${column}: aggregate first`);
		pairs.add(pair);
		return {
			datum,
			key,
			row,
			column,
			value: accessors.value(datum, index)
		};
	});
	const rows = ordered(samples.map((s) => s.row), config.rowOrder, "row");
	const columns = ordered(samples.map((s) => s.column), config.columnOrder, "column");
	const columnStep = plot.width / Math.max(1, columns.length);
	const rowStep = plot.height / Math.max(1, rows.length);
	const columnIndex = new Map(columns.map((key, i) => [key, i]));
	const rowIndex = new Map(rows.map((key, i) => [key, i]));
	const finite = samples.filter((s) => Number.isFinite(s.value));
	const values = finite.map((s) => s.value);
	return {
		cells: finite.map((s) => ({
			...s,
			x: plot.left + (columnIndex.get(s.column) ?? 0) * columnStep + columnStep * padding / 2,
			y: plot.top + (rowIndex.get(s.row) ?? 0) * rowStep + rowStep * padding / 2,
			width: columnStep * (1 - padding),
			height: rowStep * (1 - padding)
		})),
		rows: rows.map((key, i) => ({
			key,
			position: plot.top + (i + .5) * rowStep
		})),
		columns: columns.map((key, i) => ({
			key,
			position: plot.left + (i + .5) * columnStep
		})),
		valueDomain: values.length === 0 ? [0, 0] : [Math.min(...values), Math.max(...values)],
		plot
	};
}
//#endregion
export { cellGeometry };
