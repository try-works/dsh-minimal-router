import { band, linearTicks } from "./math/scale.mjs";
import { line } from "./shape/line.mjs";
import { arc } from "./shape/arc.mjs";
import { C as withTitle, S as titlesOf, _ as paintOf, c as fieldOf, d as isConstant, g as numeric, h as keysOf, l as highlightFactors, m as isText, n as withAxisFormat, s as fail, t as plotValueFormatter, y as read } from "./format-Cttn5eev.mjs";
//#region src/plot/polar.ts
/**
* Polar coordinates: x is the angle, clockwise from twelve o'clock, and y the
* radius. Scales here return angles in radians and radii in pixels; marks
* convert them to plot pixels about the facet's centre.
*/
const TAU = 2 * Math.PI;
const DEG = Math.PI / 180;
/** Room around the outer ring for angular labels. */
const LABEL_ROOM = 22;
function polarFrame(bounds, spec) {
	const options = spec.polar ?? {};
	const share = options.inner ?? 0;
	if (!(share >= 0 && share < 1)) fail("polar.inner", "must be in [0, 1)");
	const outer = Math.max(1, Math.min(bounds.width, bounds.height) / 2 - LABEL_ROOM);
	return {
		cx: bounds.left + bounds.width / 2,
		cy: bounds.top + bounds.height / 2,
		inner: outer * share,
		outer,
		start: (options.start ?? 0) * DEG
	};
}
/** A point at an angle and radius, in plot pixels. */
const toXY = (frame, angle, radius) => [frame.cx + radius * Math.sin(angle), frame.cy - radius * Math.cos(angle)];
const round = (n) => Math.round(n * 100) / 100;
const isBandDomain = (domain) => domain.every((v) => isText(v));
const continuous = (info) => {
	const [a = 0, b = 1] = info.domain.map((v) => numeric(v));
	return [a, b];
};
/** Angle and radius scales for a facet, and the rings and spokes renderers draw. */
function polarScales(xInfo, yInfo, frame) {
	const { start, inner, outer } = frame;
	const xFormat = xInfo?.spec.format;
	const xLabel = xFormat === void 0 ? String : plotValueFormatter(xFormat, "x.format");
	let x = null;
	const angles = [];
	if (xInfo !== null && isBandDomain(xInfo.domain)) {
		const domain = xInfo.domain;
		const padding = xInfo.spec.padding ?? .02;
		if (!(padding >= 0 && padding < 1)) fail("x.padding", "must be in [0, 1)");
		const half = TAU / Math.max(1, domain.length) / 2;
		const scale = band({
			domain: [...domain],
			range: [start - half, start - half + TAU],
			paddingInner: padding,
			paddingOuter: padding / 2
		});
		const known = new Set(domain);
		const first = (v) => v !== null && known.has(String(v)) ? scale.position(String(v)) : void 0;
		const middle = (v) => {
			const s = first(v);
			return s === void 0 ? void 0 : s + scale.bandwidth / 2;
		};
		for (const value of domain) angles.push({
			value,
			angle: middle(value) ?? start,
			label: xLabel(value)
		});
		x = {
			axis: axisOf(xInfo, [start, start + TAU]),
			place: middle,
			start: first,
			bandwidth: scale.bandwidth,
			baseline: start
		};
	} else if (xInfo !== null) {
		const [d0, d1] = continuous(xInfo);
		const angle = (v) => {
			const n = numeric(v);
			return Number.isFinite(n) && d1 !== d0 ? start + (n - d0) / (d1 - d0) * TAU : void 0;
		};
		for (const t of linearTicks([d0, d1], 8)) if (t < d1) angles.push({
			value: t,
			angle: angle(t) ?? start,
			label: xLabel(t)
		});
		x = {
			axis: axisOf(xInfo, [start, start + TAU]),
			place: angle,
			start: angle,
			bandwidth: 0,
			baseline: start
		};
	}
	let y = null;
	const radii = [];
	if (yInfo !== null) {
		const format = yInfo.spec.format;
		const labelOf = format === void 0 ? String : plotValueFormatter(format, "y.format");
		if (isBandDomain(yInfo.domain)) fail("y", "polar coordinates need a continuous y");
		const [d0, d1] = continuous(yInfo);
		const lo = yInfo.spec.zero === false ? d0 : Math.min(0, d0);
		const hi = Math.max(d1, lo + 1e-9);
		const radius = (v) => {
			const n = numeric(v);
			return Number.isFinite(n) ? inner + (n - lo) / (hi - lo) * (outer - inner) : void 0;
		};
		for (const t of linearTicks([lo, hi], yInfo.spec.ticks ?? 4)) if (t > lo) radii.push({
			value: t,
			radius: radius(t) ?? inner,
			label: labelOf(t)
		});
		y = {
			axis: axisOf({
				...yInfo,
				domain: [lo, hi]
			}, [inner, outer]),
			place: radius,
			start: radius,
			bandwidth: 0,
			baseline: radius(Math.max(lo, Math.min(0, hi))) ?? inner
		};
	}
	const shown = (info) => (info?.spec.axis ?? true) && info !== null;
	return {
		x,
		y,
		geometry: {
			cx: frame.cx,
			cy: frame.cy,
			inner,
			outer,
			angles: shown(xInfo) ? angles : [],
			radii: shown(yInfo) ? radii : [],
			radialAngle: radialAngleOf(angles, start),
			label: yInfo?.label ?? ""
		}
	};
}
/** Midway between the first two spokes, or an eighth of a turn on when there are none. */
const radialAngleOf = (angles, start) => {
	const [first, second] = angles;
	return first !== void 0 && second !== void 0 ? (first.angle + second.angle) / 2 : start + Math.PI / 8;
};
/** A radial tick label's position, along the radial label angle. */
function radialLabel(geometry, radius) {
	const a = geometry.radialAngle;
	return [round(geometry.cx + radius * Math.sin(a) + 2), round(geometry.cy - radius * Math.cos(a) - 2)];
}
const axisOf = (info, range) => withAxisFormat({
	type: "linear",
	orientation: "bottom",
	domain: info.domain,
	label: info.label,
	ticks: [],
	grid: false,
	range
}, info.spec.format);
/** Curves that close on themselves, for shapes over a full circle of categories. */
const CLOSED = {
	catmullRom: "catmullRomClosed",
	basis: "basisClosed",
	cardinal: "cardinalClosed"
};
const closedCurve = (curve) => curve === "catmullRom" || curve === "basis" || curve === "cardinal" ? CLOSED[curve] : void 0;
function closedPath(points, curve) {
	const closed = curve === void 0 ? void 0 : closedCurve(curve);
	if (closed !== void 0) return line(points, { curve: closed }) ?? "";
	const open = line(points) ?? "";
	return open === "" ? "" : `${open}Z`;
}
/**
* A mark's graphics in polar coordinates. Bars become wedges; lines and areas
* over a band x close into rings, as radar charts do.
*/
function polarGraphics(mark, rows, path, index, context, frame, channel) {
	const x = context.x, y = context.y;
	const keys = keysOf(rows, mark, index);
	const titles = titlesOf(rows, mark.title, `${path}.title`);
	const dims = highlightFactors(rows, mark.highlight, path);
	const opacity = mark.opacity ?? 1;
	const values = (name) => {
		const c = channel(name);
		return c === void 0 ? void 0 : read(rows, c, `${path}.${name}`);
	};
	const need = (scale, axis) => scale ?? fail(`${path}.${axis}`, "no scale could be resolved for this axis");
	switch (mark.mark) {
		case "bar": {
			const angle = need(x, "x"), radius = need(y, "y");
			if (angle.bandwidth === 0) fail(path, "a bar in polar coordinates needs a band x");
			const xs = values("x") ?? [], ys = values("y") ?? [], starts = values("y0");
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "none");
			return rows.flatMap((_, i) => {
				const a0 = angle.start(xs[i] ?? null), r1 = radius.place(ys[i] ?? null);
				const r0 = starts === void 0 ? radius.baseline : radius.place(starts[i] ?? null);
				if (a0 === void 0 || r1 === void 0 || r0 === void 0) return [];
				return [{
					kind: "path",
					key: keys[i] ?? `${index}:${i}`,
					d: arc({
						innerRadius: Math.min(r0, r1),
						outerRadius: Math.max(r0, r1),
						startAngle: a0,
						endAngle: a0 + angle.bandwidth
					}),
					translate: [round(frame.cx), round(frame.cy)],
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
			const angle = need(x, "x"), radius = need(y, "y");
			const closed = angle.bandwidth > 0;
			const paintChannel = mark.mark === "line" ? mark.stroke : mark.fill;
			const z = mark.z ?? fieldOf(paintChannel);
			const xs = values("x") ?? [], ys = values("y") ?? [];
			const groups = /* @__PURE__ */ new Map();
			rows.forEach((row, i) => {
				const key = z === void 0 ? "all" : String(row[z] ?? "");
				const group = groups.get(key);
				if (group === void 0) groups.set(key, [i]);
				else group.push(i);
			});
			const graphics = [];
			for (const [key, members] of groups) {
				const points = members.flatMap((i) => {
					const a = angle.place(xs[i] ?? null), r = radius.place(ys[i] ?? null);
					return a === void 0 || r === void 0 ? [] : [toXY(frame, a, r)];
				});
				if (points.length === 0) continue;
				const head = members.slice(0, 1).map((i) => rows[i] ?? {});
				const colour = paintOf(head, paintChannel, `${path}.${mark.mark === "line" ? "stroke" : "fill"}`, context, "currentColor")[0] ?? "currentColor";
				const title = titlesOf(head, mark.title, `${path}.title`)[0];
				if (mark.mark === "line") {
					const d = closed ? closedPath(points, mark.curve) : line(points, mark.curve === void 0 ? {} : { curve: mark.curve }) ?? "";
					if (d !== "") graphics.push({
						kind: "path",
						key,
						d,
						fill: "none",
						stroke: colour,
						strokeWidth: mark.strokeWidth ?? 1.5,
						opacity,
						...withTitle(title)
					});
					continue;
				}
				const base = members.flatMap((i) => {
					const a = angle.place(xs[i] ?? null);
					return a === void 0 ? [] : [toXY(frame, a, radius.baseline)];
				});
				const d = closed && radius.baseline <= .5 ? closedPath(points, mark.curve) : `${line([...points, ...base.reverse()]) ?? ""}Z`;
				graphics.push({
					kind: "path",
					key,
					d,
					fill: colour,
					stroke: "none",
					strokeWidth: 0,
					opacity: mark.opacity ?? .3,
					...withTitle(title)
				});
			}
			return graphics;
		}
		case "dot":
		case "text": {
			const angle = need(x, "x"), radius = need(y, "y");
			const xs = values("x") ?? [], ys = values("y") ?? [];
			const fills = paintOf(rows, mark.fill, `${path}.fill`, context, "currentColor");
			const strokes = paintOf(rows, mark.mark === "dot" ? mark.stroke : void 0, `${path}.stroke`, context, "none");
			const texts = mark.mark === "text" ? values("text") ?? [] : [];
			const sizes = values("r");
			const constantSize = mark.mark === "dot" && isConstant(mark.r);
			return rows.flatMap((_, i) => {
				const a = angle.place(xs[i] ?? null), r = radius.place(ys[i] ?? null);
				if (a === void 0 || r === void 0) return [];
				const [px, py] = toXY(frame, a, r);
				if (mark.mark === "text") {
					const text = texts[i];
					if (text === null || text === void 0) return [];
					return [{
						kind: "text",
						key: keys[i] ?? `${index}:${i}`,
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
					key: keys[i] ?? `${index}:${i}`,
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
		case "rule": {
			const strokes = paintOf(rows, mark.stroke, `${path}.stroke`, context, "currentColor");
			const spoke = mark.x !== void 0;
			const scale = need(spoke ? x : y, spoke ? "x" : "y");
			const at = values(spoke ? "x" : "y") ?? [];
			return rows.flatMap((_, i) => {
				const v = scale.place(at[i] ?? null);
				if (v === void 0) return [];
				const common = {
					key: keys[i] ?? `${index}:${i}`,
					stroke: strokes[i] ?? "currentColor",
					strokeWidth: mark.strokeWidth ?? 1,
					opacity,
					...withTitle(titles[i])
				};
				if (spoke) {
					const [x1, y1] = toXY(frame, v, frame.inner), [x2, y2] = toXY(frame, v, frame.outer);
					return [{
						kind: "line",
						...common,
						x1: round(x1),
						y1: round(y1),
						x2: round(x2),
						y2: round(y2)
					}];
				}
				return [{
					kind: "path",
					...common,
					d: circlePath(frame.cx, frame.cy, v),
					fill: "none"
				}];
			});
		}
		default: return fail(path, `the ${mark.mark} mark cannot be drawn in polar coordinates`);
	}
}
function angularLabel(geometry, angle) {
	const r = geometry.outer + 10;
	const sin = Math.sin(angle);
	return {
		x: round(geometry.cx + r * sin),
		y: round(geometry.cy - r * Math.cos(angle)),
		anchor: sin > .25 ? "start" : sin < -.25 ? "end" : "middle"
	};
}
/** A spoke from the inner to the outer ring, at an angle. */
function spokeOf(geometry, angle) {
	const sin = Math.sin(angle), cos = Math.cos(angle);
	return [
		round(geometry.cx + geometry.inner * sin),
		round(geometry.cy - geometry.inner * cos),
		round(geometry.cx + geometry.outer * sin),
		round(geometry.cy - geometry.outer * cos)
	];
}
/** A full circle as SVG path data, in two arcs. */
const circlePath = (cx, cy, r) => `M${round(cx + r)},${round(cy)}A${round(r)},${round(r)} 0 1 1 ${round(cx - r)},${round(cy)}A${round(r)},${round(r)} 0 1 1 ${round(cx + r)},${round(cy)}Z`;
//#endregion
export { radialLabel as a, polarScales as i, polarFrame as n, spokeOf as o, polarGraphics as r, angularLabel as t };
