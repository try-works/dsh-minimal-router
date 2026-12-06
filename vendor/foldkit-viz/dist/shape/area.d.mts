import { n as LineConfig } from "../line-B_c_0yO9.mjs";

//#region src/shape/area.d.ts
type AreaConfig = LineConfig;
/**
 * Generates a closed SVG path string for a filled area.
 *
 * D3 parity: d3-shape/src/area.js — topline is drawn forward with the chosen
 * curve, baseline is appended in reverse as straight segments, then closed.
 *
 * @param topline  [x, y1] points — the curved upper boundary
 * @param y0       Constant baseline y, or per-point [x, y0] array (straight baseline)
 */
declare function area(topline: ReadonlyArray<readonly [number, number]>, y0: number | ReadonlyArray<readonly [number, number]>, config?: AreaConfig): string | null;
//#endregion
export { AreaConfig, area };