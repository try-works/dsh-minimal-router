//#region src/interaction/viewport.ts
const spanOf = ([lower, upper]) => {
	const span = upper - lower;
	if (!Number.isFinite(lower) || !Number.isFinite(upper) || !Number.isFinite(span) || span <= 0) throw new RangeError("Domain must have finite increasing endpoints and a representable span");
	return span;
};
const validate = (domain, bounds, minSpan) => {
	const span = spanOf(domain);
	const boundSpan = spanOf(bounds);
	if (!Number.isFinite(minSpan) || minSpan <= 0 || minSpan > boundSpan) throw new RangeError("Minimum span must be positive and fit within bounds");
	return span;
};
/** Expand about the centre, then translate to fit bounds, preserving span when possible. */
function constrainDomain(domain, bounds, minSpan) {
	const requested = validate(domain, bounds, minSpan);
	const span = Math.max(requested, minSpan);
	if (span >= spanOf(bounds)) return [bounds[0], bounds[1]];
	let lower = domain[0] - (span - requested) / 2;
	let upper = lower + span;
	spanOf([lower, upper]);
	if (lower < bounds[0]) {
		lower = bounds[0];
		upper = lower + span;
	}
	if (upper > bounds[1]) {
		upper = bounds[1];
		lower = upper - span;
	}
	spanOf([lower, upper]);
	return [lower, upper];
}
/** Factor 0.5 halves the span; preserve the clamped anchor's fractional position. */
function zoomDomain(domain, factor, anchor, bounds, minSpan) {
	const span = validate(domain, bounds, minSpan);
	if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(anchor)) throw new RangeError("Zoom factor must be positive and anchor finite");
	const clamped = Math.max(domain[0], Math.min(domain[1], anchor));
	const fraction = (clamped - domain[0]) / span;
	const nextSpan = span * factor;
	return constrainDomain([clamped - nextSpan * fraction, clamped + nextSpan * (1 - fraction)], bounds, minSpan);
}
/** Translate in domain units; no dependence on pixels or browser state. */
function panDomain(domain, delta, bounds, minSpan) {
	validate(domain, bounds, minSpan);
	if (!Number.isFinite(delta)) throw new RangeError("Pan delta must be finite");
	return constrainDomain([domain[0] + delta, domain[1] + delta], bounds, minSpan);
}
//#endregion
export { constrainDomain, panDomain, zoomDomain };
