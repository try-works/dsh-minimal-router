//#region src/interaction/viewport.d.ts
type ContinuousDomain = readonly [number, number];
/** Expand about the centre, then translate to fit bounds, preserving span when possible. */
declare function constrainDomain(domain: ContinuousDomain, bounds: ContinuousDomain, minSpan: number): ContinuousDomain;
/** Factor 0.5 halves the span; preserve the clamped anchor's fractional position. */
declare function zoomDomain(domain: ContinuousDomain, factor: number, anchor: number, bounds: ContinuousDomain, minSpan: number): ContinuousDomain;
/** Translate in domain units; no dependence on pixels or browser state. */
declare function panDomain(domain: ContinuousDomain, delta: number, bounds: ContinuousDomain, minSpan: number): ContinuousDomain;
//#endregion
export { ContinuousDomain, constrainDomain, panDomain, zoomDomain };