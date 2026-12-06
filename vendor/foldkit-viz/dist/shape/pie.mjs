//#region src/shape/pie.ts
const tau = 2 * Math.PI;
const defaultSortValues = (a, b) => b - a;
function asNumber(value) {
	return Number(value);
}
function pie(data, config = {}) {
	const getValue = config.value ?? asNumber;
	const startAngle = config.startAngle ?? 0;
	const endAngle = config.endAngle ?? tau;
	const padAngle = config.padAngle ?? 0;
	const sortValues = "sortValues" in config ? config.sortValues : defaultSortValues;
	const sort = "sort" in config ? config.sort : null;
	const n = data.length;
	const values = Array.from({ length: n }, (_, i) => getValue(data[i], i));
	const indices = Array.from({ length: n }, (_, i) => i);
	if (sort != null) indices.sort((a, b) => sort(data[a], data[b]));
	else if (sortValues != null) indices.sort((a, b) => sortValues(values[a], values[b]));
	const sum = values.reduce((acc, v) => acc + Math.max(0, v), 0);
	const da = Math.min(tau, Math.max(-tau, endAngle - startAngle));
	const effectivePad = Math.min(Math.abs(da) / n, padAngle);
	const k = sum > 0 ? (Math.abs(da) - effectivePad * n) / sum : 0;
	let a = startAngle;
	const arcs = new Array(n);
	for (let i = 0; i < n; i++) {
		const j = indices[i];
		const v = Math.max(0, values[j]);
		const arcEnd = a + (v > 0 ? v * k + effectivePad : 0) * Math.sign(da);
		arcs[j] = {
			data: data[j],
			value: v,
			index: i,
			startAngle: a,
			endAngle: arcEnd,
			padAngle: effectivePad
		};
		a = arcEnd;
	}
	return arcs;
}
//#endregion
export { pie };
