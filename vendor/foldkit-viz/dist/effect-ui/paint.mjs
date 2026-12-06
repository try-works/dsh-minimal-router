//#region src/svg/paint-validation.ts
function validId(id) {
	if (!/^[A-Za-z][A-Za-z0-9_.:-]*$/.test(id)) throw new RangeError("Paint id must be a non-empty SVG identifier");
}
function positive(value) {
	if (!Number.isFinite(value) || value <= 0) throw new RangeError("Paint dimensions must be finite and positive");
}
function gradientStops(options) {
	validId(options.id);
	let previous = -1;
	if (options.stops.length === 0) throw new RangeError("Gradient requires at least one stop");
	return options.stops.map(({ offset, colour, opacity = 1 }) => {
		if (!Number.isFinite(offset) || offset < previous || offset < 0 || offset > 1 || !Number.isFinite(opacity) || opacity < 0 || opacity > 1) throw new RangeError("Gradient stops must be ordered within [0, 1]");
		previous = offset;
		return {
			offset,
			colour,
			opacity
		};
	});
}
function validateDotPattern(id, spacing, radius) {
	validId(id);
	positive(spacing);
	positive(radius);
	if (radius * 2 >= spacing) throw new RangeError("Dot diameter must be smaller than spacing");
}
function validateHatch(id, spacing, width, angle) {
	validId(id);
	positive(spacing);
	positive(width);
	if (!Number.isFinite(angle)) throw new RangeError("Hatch angle must be finite");
}
//#endregion
//#region src/effect-ui/paint.ts
function stops(h, options) {
	return gradientStops(options).map(({ offset, colour, opacity }) => h.el("stop").attrs({
		offset: String(offset),
		"stop-color": colour,
		"stop-opacity": String(opacity)
	}));
}
/** Paint identifiers are caller-owned and unique across the containing page. */
function dotPattern(h, { id, colour, spacing, radius = 1 }) {
	validateDotPattern(id, spacing, radius);
	return h.el("pattern").attrs({
		id,
		patternUnits: "userSpaceOnUse",
		width: String(spacing),
		height: String(spacing)
	}).children(h.el("circle").attrs({
		cx: String(spacing / 2),
		cy: String(spacing / 2),
		r: String(radius),
		fill: colour
	}));
}
function hatchPattern(h, { id, colour, spacing, strokeWidth = 1, angle = 45 }) {
	validateHatch(id, spacing, strokeWidth, angle);
	return h.el("pattern").attrs({
		id,
		patternUnits: "userSpaceOnUse",
		width: String(spacing),
		height: String(spacing),
		patternTransform: `rotate(${angle})`
	}).children(h.el("line").attrs({
		x1: "0",
		x2: "0",
		y1: "0",
		y2: String(spacing),
		stroke: colour,
		"stroke-width": String(strokeWidth)
	}));
}
function linearGradient(h, options) {
	const { id, x1 = "0%", y1 = "0%", x2 = "100%", y2 = "0%" } = options;
	return h.el("linearGradient").attrs({
		id,
		x1,
		y1,
		x2,
		y2
	}).children(stops(h, options));
}
function radialGradient(h, options) {
	const { id, cx = "50%", cy = "50%", radius = "50%" } = options;
	return h.el("radialGradient").attrs({
		id,
		cx,
		cy,
		r: radius
	}).children(stops(h, options));
}
//#endregion
export { dotPattern, hatchPattern, linearGradient, radialGradient };
