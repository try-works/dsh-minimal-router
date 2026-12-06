import { t as compilePlot } from "./compile-Bb4riQ9I.mjs";
import { r as plotTables, t as describePlot } from "./describe-_B8astfq.mjs";
import { plotHtml, plotSvg } from "./svg/plot.mjs";
//#region src/svg/jupyter.ts
/**
* Inline charts in Jupyter notebooks run by a JavaScript kernel: Deno's
* (`deno jupyter`) and the community Bun kernel both display a cell's value
* through the method under this symbol, which returns a MIME bundle. The front
* end shows the richest type it supports: the HTML figure, then the SVG, then
* the text summary.
*/
const jupyterDisplay = Symbol.for("Jupyter.display");
/** A compiled plot as a MIME bundle, such as for `Deno.jupyter.display(bundle, { raw: true })`. */
function plotMimeBundle(geometry, options = {}) {
	const { table: _table, tables: _tables, ...svgOptions } = options;
	return {
		"text/html": plotHtml(geometry, options),
		"image/svg+xml": plotSvg(geometry, svgOptions),
		"text/plain": [geometry.title, describePlot(geometry)].filter((part) => part !== "").join(". ")
	};
}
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
function displayPlot(spec, options = {}) {
	const geometry = compilePlot(spec);
	const bundle = plotMimeBundle(geometry, {
		summary: true,
		tables: Object.hasOwn(options, "table") || Object.hasOwn(options, "tables") ? void 0 : plotTables(spec, geometry),
		...options
	});
	return { [jupyterDisplay]: () => bundle };
}
//#endregion
export { displayPlot, jupyterDisplay, plotMimeBundle };
