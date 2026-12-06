import { P as PlotGeometry } from "../types-HEoq4Hki.mjs";

//#region src/canvas/plot.d.ts
/**
 * Paints compiled plot geometry (ADR 0037) on a 2D canvas context: grid,
 * axes, facet headings and every mark, with packed points drawn in one pass
 * per colour. Framework-free and listener-free: call it when the canvas
 * mounts or the geometry changes. On a page, legends stay HTML (effect-ui/plot);
 * canvas/image paints a whole image, legends and background included.
 */
/** A path built from SVG path data; Path2D in a browser. Opaque to the painter. */
interface PlotPath {}
/**
 * The parts of CanvasRenderingContext2D the painter uses, typed without the DOM
 * library so the package needs none; a browser's context satisfies it.
 */
type PlotCanvasContext = {
  /** Assigned colour strings; read types differ by platform. */fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: 'left' | 'right' | 'center' | 'start' | 'end';
  textBaseline: 'top' | 'hanging' | 'middle' | 'alphabetic' | 'ideographic' | 'bottom';
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  fill(path?: PlotPath): void;
  stroke(path?: PlotPath): void;
  fillText(text: string, x: number, y: number): void;
  translate(x: number, y: number): void;
  clip(): void;
};
type PlotCanvasColors = Readonly<{
  /** Used wherever the geometry says currentColor. */current: string;
  text: string;
  mutedText: string;
  grid: string;
  axis: string;
}>;
type PaintPlotOptions = Readonly<{
  /** Device pixels per CSS pixel. Default 1. */pixelRatio?: number;
  colors?: PlotCanvasColors;
  fontFamily?: string;
  labelSize?: number; /** Builds a path from SVG path data. Default: the platform's Path2D. */
  makePath?: (d: string) => PlotPath; /** Fills the plot area after clearing it. Default: left clear. */
  background?: string; /** Paint dense dot marks. False leaves them to a GPU layer above (webgl/points). Default true. */
  points?: boolean;
}>;
declare const defaultCanvasColors: PlotCanvasColors;
declare function paintPlot(ctx: PlotCanvasContext, geometry: PlotGeometry, options?: PaintPlotOptions): void;
/** The parts of HTMLCanvasElement used to size and paint a canvas. */
type PlotCanvasElement = {
  width: number;
  height: number;
  getContext(kind: '2d'): PlotCanvasContext | null;
};
/** Sizes a canvas for the pixel ratio and paints the geometry on it. */
declare function paintCanvas(canvas: PlotCanvasElement, geometry: PlotGeometry, options?: PaintPlotOptions): void;
//#endregion
export { PaintPlotOptions, PlotCanvasColors, PlotCanvasContext, PlotCanvasElement, PlotPath, defaultCanvasColors, paintCanvas, paintPlot };