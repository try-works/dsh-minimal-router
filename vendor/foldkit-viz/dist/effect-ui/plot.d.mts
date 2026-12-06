import { P as PlotGeometry } from "../types-HEoq4Hki.mjs";
import { i as currentColorPalette, n as PlotOverlay, r as PlotPalette, t as PlotChartOptions } from "../render-BOEVpEs9.mjs";
import { Component, Mount, View } from "effect/ui";
import { Html } from "effect/ui/html";

//#region src/effect-ui/plot.d.ts
/** Renders shared Viz geometry as an Effect UI SVG figure with optional data tables. */
declare function plotChart<M>(h: Html.H<M>, geometry: PlotGeometry, options?: PlotChartOptions): View.Content<M>;
type CanvasNode = ReturnType<NonNullable<Html.Tags<never>['canvas']['~HostNode']>>;
type CanvasLayer<M> = Readonly<{
  key: string;
  onMount: Mount.Issued<M | Component.Noop, never, CanvasNode, never>;
}>;
type PlotCanvasOptions<M> = PlotChartOptions & CanvasLayer<M> & Readonly<{
  pointsLayer?: CanvasLayer<M>;
}>;
/** Keeps the painted canvas and optional GPU layer intact while SVG overlays change. */
declare function plotCanvas<M>(h: Html.H<M>, geometry: PlotGeometry, options: PlotCanvasOptions<M>): Html.Element<M, never, Html.Events, HTMLElementTagNameMap, "figure">;
//#endregion
export { PlotCanvasOptions, type PlotChartOptions, type PlotOverlay, type PlotPalette, currentColorPalette, plotCanvas, plotChart };