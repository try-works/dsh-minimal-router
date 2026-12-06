//#region src/math/schemes.d.ts
/**
 * Named colour schemes — parity with d3-scale-chromatic.
 *
 * Categorical arrays can be used with `ordinal()` from `math/scale`.
 * Sequential/diverging arrays can be passed to `interpolateRgbBasis()` from
 * `math/color` to produce a continuous interpolator.
 */
/** Tableau10 — 10 visually distinct colours, best default for categorical data */
declare const tableau10: ReadonlyArray<string>;
/** D3 category10 (same as Observable10) */
declare const category10: ReadonlyArray<string>;
/** Dark2 — 8 dark, print-safe colours */
declare const dark2: ReadonlyArray<string>;
/** Set1 — 9 bright colours */
declare const set1: ReadonlyArray<string>;
/** Blues — white to dark blue */
declare const blues: ReadonlyArray<string>;
/** Greens — white to dark green */
declare const greens: ReadonlyArray<string>;
/** Reds — white to dark red */
declare const reds: ReadonlyArray<string>;
/** Oranges — white to dark orange */
declare const oranges: ReadonlyArray<string>;
/** Purples — white to dark purple */
declare const purples: ReadonlyArray<string>;
/** RdBu — red (low) → white (mid) → blue (high) */
declare const rdBu: ReadonlyArray<string>;
/** Spectral — red → yellow → green → blue (perceptually balanced rainbow) */
declare const spectral: ReadonlyArray<string>;
/** RdYlGn — red → yellow → green */
declare const rdYlGn: ReadonlyArray<string>;
/** BrBG — brown → white → teal */
declare const brBG: ReadonlyArray<string>;
/** Wong (2011) — 8-colour palette optimised for colour-blind viewers */
declare const wong: ReadonlyArray<string>;
/** IBM Carbon Design System categorical palette — colour-blind safe */
declare const ibmCarbon: ReadonlyArray<string>;
/**
 * Tol muted — Paul Tol's muted qualitative palette (colour-blind safe, print-friendly).
 * Ref: https://personal.sron.nl/~pault/
 */
declare const tolMuted: ReadonlyArray<string>;
/**
 * Viridis — perceptually uniform, colour-blind safe, print-safe.
 * 11-stop sample from the full continuous palette.
 */
declare const viridis: ReadonlyArray<string>;
/** Magma — perceptually uniform, colour-blind safe */
declare const magma: ReadonlyArray<string>;
/** Inferno — perceptually uniform, colour-blind safe */
declare const inferno: ReadonlyArray<string>;
/** Plasma — perceptually uniform, colour-blind safe */
declare const plasma: ReadonlyArray<string>;
/**
 * Cividis — colour-blind optimised sequential (deuteranopia/protanopia safe).
 * Designed to look identical to both colour-blind and non-colour-blind viewers.
 */
declare const cividis: ReadonlyArray<string>;
//#endregion
export { blues, brBG, category10, cividis, dark2, greens, ibmCarbon, inferno, magma, oranges, plasma, purples, rdBu, rdYlGn, reds, set1, spectral, tableau10, tolMuted, viridis, wong };