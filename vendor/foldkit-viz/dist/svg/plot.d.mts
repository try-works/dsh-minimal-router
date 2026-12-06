import { P as PlotGeometry } from "../types-HEoq4Hki.mjs";
import { i as currentColorPalette, n as PlotOverlay, r as PlotPalette, t as PlotChartOptions } from "../render-BOEVpEs9.mjs";
import { n as paletteOf, t as PlotTheme } from "../theme-eNlIKkvv.mjs";

//#region src/svg/plot.d.ts
type PlotSvgOptions = Omit<PlotChartOptions, 'palette' | 'table' | 'tables'> & Readonly<{
  /** Default `'light'`: concrete colours, since an image has no page colour to inherit. */theme?: PlotTheme; /** Paint the theme's background behind the chart. Default true. */
  background?: boolean;
}>;
/**
 * The chart as a standalone SVG document: marks, axes, title and description,
 * then its legends drawn below the plot (the document grows to fit them),
 * over the theme's background. `legend: false` and `background: false` leave
 * them out.
 */
declare function plotSvg(geometry: PlotGeometry, options?: PlotSvgOptions): string;
type PlotHtmlOptions = PlotChartOptions & Readonly<{
  /**
   * A theme for a chart that should not follow its page: the figure then
   * paints the theme's background and text colour. Takes precedence over
   * `palette`.
   */
  theme?: PlotTheme;
}>;
/**
 * The whole chart as an HTML fragment, the same markup effect-ui/plot's
 * `plotChart` renders: a figure holding the SVG, its data table and legends,
 * in the page's colour unless given a theme.
 */
declare function plotHtml(geometry: PlotGeometry, options?: PlotHtmlOptions): string;
//#endregion
export { type PlotChartOptions, PlotHtmlOptions, type PlotOverlay, type PlotPalette, PlotSvgOptions, type PlotTheme, currentColorPalette, paletteOf, plotHtml, plotSvg };