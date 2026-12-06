import { F as PlotSpec, P as PlotGeometry } from "./types-HEoq4Hki.mjs";
import { PlotHtmlOptions } from "./svg/plot.mjs";

//#region src/svg/jupyter.d.ts
/**
 * Inline charts in Jupyter notebooks run by a JavaScript kernel: Deno's
 * (`deno jupyter`) and the community Bun kernel both display a cell's value
 * through the method under this symbol, which returns a MIME bundle. The front
 * end shows the richest type it supports: the HTML figure, then the SVG, then
 * the text summary.
 */
declare const jupyterDisplay: unique symbol;
type PlotMimeBundle = Readonly<{
  /** The figure: SVG, legends and a visually hidden data table, in the notebook's text colour. */'text/html': string; /** The chart alone in concrete colours, for exports and front ends without HTML. */
  'image/svg+xml': string; /** What the chart shows, in words. */
  'text/plain': string;
}>;
type JupyterDisplayable = Readonly<{
  [jupyterDisplay]: () => PlotMimeBundle;
}>;
/**
 * What a notebook shows: the figure's options, and a theme for both pictures.
 * Without a theme the HTML follows the notebook and the SVG uses `light`.
 */
type PlotDisplayOptions = Omit<PlotHtmlOptions, 'palette'>;
/** A compiled plot as a MIME bundle, such as for `Deno.jupyter.display(bundle, { raw: true })`. */
declare function plotMimeBundle(geometry: PlotGeometry, options?: PlotDisplayOptions): PlotMimeBundle;
/**
 * A spec ready to show as a cell's value: compiled now, so a spec error is
 * raised here, with the plain-language summary and the data table on unless
 * the options turn them off.
 *
 * ```ts
 * import { displayPlot } from 'npm:@opsydyn/foldkit-viz/jupyter';
 * displayPlot({ width: 480, height: 300, data, marks: [{ mark: 'dot', x: 'a', y: 'b' }] });
 * ```
 */
declare function displayPlot(spec: PlotSpec, options?: PlotDisplayOptions): JupyterDisplayable;
//#endregion
export { JupyterDisplayable, PlotDisplayOptions, PlotMimeBundle, displayPlot, jupyterDisplay, plotMimeBundle };