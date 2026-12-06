import { x as viridis, y as tableau10 } from "../schemes-BeOqQBfu.mjs";
import { linear, linearTicks, niceLinear } from "../math/scale.mjs";
import { i as readable } from "../describe-_B8astfq.mjs";
//#region src/chart/space3d.ts
const fail = (message) => {
	throw new RangeError(message);
};
function space3d(domains, options = {}) {
	const h = options.half ?? 1;
	const count = options.ticks ?? 5;
	const nice = (name) => {
		const [lo, hi] = domains[name];
		if (!Number.isFinite(lo) || !Number.isFinite(hi)) fail(`space3d: ${name} domain must be finite`);
		return lo === hi ? [lo - .5, hi + .5] : niceLinear([lo, hi], count);
	};
	const dx = nice("x"), dy = nice("y"), dz = nice("z");
	const sx = linear({
		domain: dx,
		range: [-h, h]
	});
	const sy = linear({
		domain: dy,
		range: [h, -h]
	});
	const sz = linear({
		domain: dz,
		range: [-h, h]
	});
	const place = (x, y, z) => [
		sx(x),
		sz(z),
		sy(y)
	];
	const corners = [-h, h];
	const box = [];
	for (const a of corners) for (const b of corners) {
		box.push([[
			-h,
			a,
			b
		], [
			h,
			a,
			b
		]]);
		box.push([[
			a,
			-h,
			b
		], [
			a,
			h,
			b
		]]);
		box.push([[
			a,
			b,
			-h
		], [
			a,
			b,
			h
		]]);
	}
	const pad = h * .12;
	const ticksOf = (domain) => linearTicks(domain, count);
	const xTicks = ticksOf(dx), yTicks = ticksOf(dy), zTicks = ticksOf(dz);
	const grid = [
		...xTicks.map((t) => [[
			sx(t),
			-h,
			h
		], [
			sx(t),
			-h,
			-h
		]]),
		...yTicks.map((t) => [[
			-h,
			-h,
			sy(t)
		], [
			h,
			-h,
			sy(t)
		]]),
		...xTicks.map((t) => [[
			sx(t),
			-h,
			-h
		], [
			sx(t),
			h,
			-h
		]]),
		...zTicks.map((t) => [[
			-h,
			sz(t),
			-h
		], [
			h,
			sz(t),
			-h
		]]),
		...yTicks.map((t) => [[
			-h,
			-h,
			sy(t)
		], [
			-h,
			h,
			sy(t)
		]]),
		...zTicks.map((t) => [[
			-h,
			sz(t),
			h
		], [
			-h,
			sz(t),
			-h
		]])
	];
	const titles = {
		x: "x",
		y: "y",
		z: "z",
		...options.labels
	};
	const axes = [
		{
			name: "x",
			label: titles.x,
			labelPosition: [
				0,
				-h - pad * 3,
				h + pad * 3
			],
			ticks: xTicks.map((t) => ({
				value: t,
				label: readable(t),
				position: [
					sx(t),
					-h - pad,
					h + pad
				]
			}))
		},
		{
			name: "y",
			label: titles.y,
			labelPosition: [
				h + pad * 3,
				-h - pad * 3,
				0
			],
			ticks: yTicks.map((t) => ({
				value: t,
				label: readable(t),
				position: [
					h + pad,
					-h - pad,
					sy(t)
				]
			}))
		},
		{
			name: "z",
			label: titles.z,
			labelPosition: [
				-h - pad,
				h + pad * 2.5,
				h + pad
			],
			ticks: zTicks.map((t) => ({
				value: t,
				label: readable(t),
				position: [
					-h - pad,
					sz(t),
					h + pad
				]
			}))
		}
	];
	return {
		half: h,
		domains: {
			x: dx,
			y: dy,
			z: dz
		},
		place,
		box,
		grid,
		axes
	};
}
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i;
/** A hex or rgb() colour as a 0xRRGGBB number, as 3D renderers take colours. */
function rgbOf(colour) {
	const hex = HEX.exec(colour)?.[1];
	if (hex !== void 0) {
		const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
		return Number.parseInt(full, 16);
	}
	const rgb = RGB.exec(colour);
	if (rgb !== null) return Number(rgb[1]) << 16 | Number(rgb[2]) << 8 | Number(rgb[3]);
	return fail(`space3d reads hex and rgb() colours, not "${colour}"`);
}
/** The finite extent of values, or [0, 1] when there are none. */
const extentOf = (values) => {
	let lo = Number.POSITIVE_INFINITY, hi = Number.NEGATIVE_INFINITY;
	for (const v of values) if (Number.isFinite(v)) {
		if (v < lo) lo = v;
		if (v > hi) hi = v;
	}
	return lo <= hi ? [lo, hi] : [0, 1];
};
function scatter3d(data, accessors, options = {}) {
	const xs = data.map(accessors.x), ys = data.map(accessors.y), zs = data.map(accessors.z);
	const space = space3d({
		x: options.domains?.x ?? extentOf(xs),
		y: options.domains?.y ?? extentOf(ys),
		z: options.domains?.z ?? extentOf(zs)
	}, options);
	const palette = (options.palette ?? tableau10).map(rgbOf);
	const categories = [];
	const colourOf = (d) => {
		if (accessors.color === void 0) return palette[0] ?? 0;
		const category = accessors.color(d);
		let at = categories.indexOf(category);
		if (at < 0) at = categories.push(category) - 1;
		return palette[at % palette.length] ?? 0;
	};
	const positions = [], colors = [], rows = [];
	data.forEach((d, i) => {
		const x = xs[i] ?? NaN, y = ys[i] ?? NaN, z = zs[i] ?? NaN;
		if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
		positions.push(space.place(x, y, z));
		colors.push(colourOf(d));
		rows.push(i);
	});
	return {
		space,
		positions,
		colors,
		rows,
		legend: categories.map((label, i) => ({
			label,
			color: palette[i % palette.length] ?? 0
		}))
	};
}
/** A colour `t` of the way along evenly spaced stops, blended in RGB; the ends exact. */
function along(stops, t) {
	if (stops.length === 1) return stops[0] ?? 0;
	const at = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
	const i = Math.min(stops.length - 2, Math.floor(at));
	const a = stops[i] ?? 0, b = stops[i + 1] ?? 0;
	const f = at - i;
	const mix = (shift) => Math.round((a >> shift & 255) + ((b >> shift & 255) - (a >> shift & 255)) * f);
	return mix(16) << 16 | mix(8) << 8 | mix(0);
}
/**
* A surface z = f(x, y) over a grid, as a wireframe coloured by height: lines
* along each row and each column. A filled mesh needs triangle geometry a 3D
* renderer takes as such; this stays plain segments any renderer draws.
*/
function surface3d(grid, options = {}) {
	const { xs, ys, z } = grid;
	if (z.length !== ys.length) fail(`surface3d: ${z.length} rows of z for ${ys.length} ys`);
	z.forEach((row, j) => {
		if (row.length !== xs.length) fail(`surface3d: z row ${j} has ${row.length} values for ${xs.length} xs`);
	});
	const range = extentOf(z.flat());
	const space = space3d({
		x: extentOf(xs),
		y: extentOf(ys),
		z: range
	}, options);
	const stops = (options.scheme ?? viridis).map(rgbOf);
	const colourOf = (height) => along(stops, range[1] === range[0] ? 0 : (height - range[0]) / (range[1] - range[0]));
	const points = [], colors = [];
	const vertex = (i, j) => {
		const height = z[j]?.[i] ?? NaN;
		points.push(space.place(xs[i] ?? 0, ys[j] ?? 0, height));
		colors.push(colourOf(height));
	};
	for (let j = 0; j < ys.length; j += 1) for (let i = 0; i + 1 < xs.length; i += 1) {
		vertex(i, j);
		vertex(i + 1, j);
	}
	for (let i = 0; i < xs.length; i += 1) for (let j = 0; j + 1 < ys.length; j += 1) {
		vertex(i, j);
		vertex(i, j + 1);
	}
	return {
		space,
		points,
		colors,
		range
	};
}
//#endregion
export { rgbOf, scatter3d, space3d, surface3d };
