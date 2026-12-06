//#region src/math/contour.ts
function density2d(points, config) {
	const { nx, ny, bandwidth = 1 } = config;
	const [x0, x1] = config.x;
	const [y0, y1] = config.y;
	const h2 = bandwidth * bandwidth;
	const cellW = (x1 - x0) / (nx - 1);
	const cellH = (y1 - y0) / (ny - 1);
	const values = new Float64Array(nx * ny);
	for (let j = 0; j < ny; j++) {
		const gy = y0 + j * cellH;
		for (let i = 0; i < nx; i++) {
			const gx = x0 + i * cellW;
			let sum = 0;
			for (const pt of points) {
				const dx = (gx - pt[0]) / bandwidth;
				const dy = (gy - pt[1]) / bandwidth;
				const d2 = dx * dx + dy * dy;
				if (d2 < 1) {
					const w = 1 - d2;
					sum += w * w;
				}
			}
			values[j * nx + i] = sum / (points.length * h2 * Math.PI);
		}
	}
	return values;
}
function contourLines(values, nx, ny, thresh) {
	const segs = [];
	for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
		const v00 = values[j * nx + i] ?? 0;
		const v10 = values[j * nx + i + 1] ?? 0;
		const v11 = values[(j + 1) * nx + i + 1] ?? 0;
		const v01 = values[(j + 1) * nx + i] ?? 0;
		const c = (v00 >= thresh ? 1 : 0) | (v10 >= thresh ? 2 : 0) | (v11 >= thresh ? 4 : 0) | (v01 >= thresh ? 8 : 0);
		if (c === 0 || c === 15) continue;
		const tb = v10 !== v00 ? (thresh - v00) / (v10 - v00) : .5;
		const tr = v11 !== v10 ? (thresh - v10) / (v11 - v10) : .5;
		const tt = v11 !== v01 ? (thresh - v01) / (v11 - v01) : .5;
		const tl = v01 !== v00 ? (thresh - v00) / (v01 - v00) : .5;
		const bottom = [i + tb, j];
		const right = [i + 1, j + tr];
		const top = [i + tt, j + 1];
		const left = [i, j + tl];
		switch (c) {
			case 1:
			case 14:
				segs.push([left, bottom]);
				break;
			case 2:
			case 13:
				segs.push([bottom, right]);
				break;
			case 3:
			case 12:
				segs.push([left, right]);
				break;
			case 4:
			case 11:
				segs.push([right, top]);
				break;
			case 5:
				segs.push([left, bottom], [right, top]);
				break;
			case 6:
			case 9:
				segs.push([bottom, top]);
				break;
			case 7:
			case 8:
				segs.push([left, top]);
				break;
			case 10:
				segs.push([bottom, right], [top, left]);
				break;
		}
	}
	return segs;
}
function segmentsToPath(segments, xScale, yScale) {
	return segments.map(([a, b]) => `M${xScale(a[0])},${yScale(a[1])}L${xScale(b[0])},${yScale(b[1])}`).join("");
}
//#endregion
export { contourLines, density2d, segmentsToPath };
