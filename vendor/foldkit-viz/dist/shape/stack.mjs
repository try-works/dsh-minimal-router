//#region src/shape/stack.ts
function orderIdentity(series) {
	return Array.from({ length: series.length }, (_, i) => i);
}
function seriesSum(s) {
	let total = 0;
	for (const pt of s) total += pt.y1 || 0;
	return total;
}
function orderAscending(series) {
	const sums = series.map(seriesSum);
	return orderIdentity(series).sort((a, b) => (sums[a] ?? 0) - (sums[b] ?? 0));
}
function orderAppearance(series) {
	const peaks = series.map((s) => {
		let maxJ = 0;
		let maxV = -Infinity;
		for (let i = 0; i < s.length; ++i) {
			const v = s[i]?.y1 ?? 0;
			if (v > maxV) {
				maxV = v;
				maxJ = i;
			}
		}
		return maxJ;
	});
	return orderIdentity(series).sort((a, b) => (peaks[a] ?? 0) - (peaks[b] ?? 0));
}
function orderInsideOut(series) {
	const n = series.length;
	const sums = series.map(seriesSum);
	const order = orderAppearance(series);
	let top = 0;
	let bottom = 0;
	const tops = [];
	const bottoms = [];
	for (let i = 0; i < n; ++i) {
		const j = order[i] ?? 0;
		if (top < bottom) {
			top += sums[j] ?? 0;
			tops.push(j);
		} else {
			bottom += sums[j] ?? 0;
			bottoms.push(j);
		}
	}
	return [...bottoms.reverse(), ...tops];
}
function computeOrder(series, mode) {
	switch (mode) {
		case "ascending": return orderAscending(series);
		case "descending": return orderAscending(series).reverse();
		case "insideOut": return orderInsideOut(series);
		default: return orderIdentity(series);
	}
}
function applyOffsetNone(series, order) {
	const n = series.length;
	if (n <= 1) return;
	const m = series[order[0] ?? 0]?.length ?? 0;
	for (let i = 1; i < n; ++i) {
		const s0 = series[order[i - 1] ?? 0];
		const s1 = series[order[i] ?? 0];
		if (!s0 || !s1) continue;
		for (let j = 0; j < m; ++j) {
			const prev = s0[j];
			const cur = s1[j];
			if (!prev || !cur) continue;
			const baseline = Number.isNaN(prev.y1) ? prev.y0 : prev.y1;
			cur.y0 = baseline;
			cur.y1 += baseline;
		}
	}
}
function applyOffsetExpand(series, order) {
	const n = series.length;
	if (n === 0) return;
	const m = series[0]?.length ?? 0;
	for (let j = 0; j < m; ++j) {
		let y = 0;
		for (let i = 0; i < n; ++i) y += series[i]?.[j]?.y1 || 0;
		if (y) for (let i = 0; i < n; ++i) {
			const pt = series[i]?.[j];
			if (pt) pt.y1 /= y;
		}
	}
	applyOffsetNone(series, order);
}
function applyOffsetSilhouette(series, order) {
	const n = series.length;
	if (n === 0) return;
	const s0 = series[order[0] ?? 0];
	if (!s0) return;
	const m = s0.length;
	for (let j = 0; j < m; ++j) {
		let y = 0;
		for (let i = 0; i < n; ++i) y += series[i]?.[j]?.y1 || 0;
		const pt = s0[j];
		if (!pt) continue;
		pt.y0 = -y / 2;
		pt.y1 += pt.y0;
	}
	applyOffsetNone(series, order);
}
function applyOffsetWiggle(series, order) {
	const n = series.length;
	if (n === 0) return;
	const s0 = series[order[0] ?? 0];
	if (!s0) return;
	const m = s0.length;
	if (m === 0) return;
	let y = 0;
	for (let j = 1; j < m; ++j) {
		let s1 = 0;
		let s2 = 0;
		for (let i = 0; i < n; ++i) {
			const si = series[order[i] ?? 0];
			if (!si) continue;
			const sij0 = si[j]?.y1 || 0;
			let s3 = (sij0 - (si[j - 1]?.y1 || 0)) / 2;
			for (let k = 0; k < i; ++k) {
				const sk = series[order[k] ?? 0];
				if (sk) s3 += (sk[j]?.y1 || 0) - (sk[j - 1]?.y1 || 0);
			}
			s1 += sij0;
			s2 += s3 * sij0;
		}
		const pt = s0[j - 1];
		if (pt) {
			pt.y0 = y;
			pt.y1 += y;
		}
		if (s1) y -= s2 / s1;
	}
	const last = s0[m - 1];
	if (last) {
		last.y0 = y;
		last.y1 += y;
	}
	applyOffsetNone(series, order);
}
function applyOffset(series, order, mode) {
	switch (mode) {
		case "expand":
			applyOffsetExpand(series, order);
			break;
		case "silhouette":
			applyOffsetSilhouette(series, order);
			break;
		case "wiggle":
			applyOffsetWiggle(series, order);
			break;
		default:
			applyOffsetNone(series, order);
			break;
	}
}
function stack(data, config) {
	const { keys, value = (d, k) => d[k] ?? 0, order: orderMode = "none", offset: offsetMode = "none" } = config;
	const n = keys.length;
	const series = keys.map((key) => {
		return Object.assign(new Array(), {
			key,
			index: 0
		});
	});
	for (const d of data) for (let i = 0; i < n; ++i) {
		const key = keys[i];
		if (key === void 0) continue;
		series[i]?.push({
			y0: 0,
			y1: Math.max(0, value(d, key)),
			data: d
		});
	}
	const order = computeOrder(series, orderMode);
	for (let i = 0; i < n; ++i) {
		const s = series[order[i] ?? 0];
		if (s) s.index = i;
	}
	applyOffset(series, order, offsetMode);
	return series.map((s) => ({
		key: s.key,
		index: s.index,
		bands: s.map((pt) => ({
			y0: pt.y0,
			y1: pt.y1,
			data: pt.data
		}))
	}));
}
//#endregion
export { stack };
