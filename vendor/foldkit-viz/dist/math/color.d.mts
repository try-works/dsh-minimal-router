//#region src/math/color.d.ts
declare function interpolateRgb(c0: string, c1: string): (t: number) => string;
declare function interpolateRgbBasis(colors: ReadonlyArray<string>): (t: number) => string;
type ColorScaleConfig = Readonly<{
  domain: readonly [number, number];
  interpolator: (t: number) => string;
  clamp?: boolean;
}>;
declare function colorScale(config: ColorScaleConfig): (value: number) => string;
type DivergingScaleConfig = Readonly<{
  /** Three-value domain: [min, pivot, max] */domain: readonly [number, number, number];
  interpolator: (t: number) => string;
  clamp?: boolean;
}>;
declare function divergingScale(config: DivergingScaleConfig): (value: number) => string;
declare function interpolateHsl(c0: string, c1: string): (t: number) => string;
declare function interpolateLab(c0: string, c1: string): (t: number) => string;
/**
 * The WCAG 2 contrast ratio of two opaque hex colours, from 1 (none) to 21
 * (black on white): at least 4.5 for body text, 7 for AAA text, and 3 for
 * graphics a reader needs, such as axes. Order does not matter.
 */
declare function contrastRatio(a: string, b: string): number;
//#endregion
export { ColorScaleConfig, DivergingScaleConfig, colorScale, contrastRatio, divergingScale, interpolateHsl, interpolateLab, interpolateRgb, interpolateRgbBasis };