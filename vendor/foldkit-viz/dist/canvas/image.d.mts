import { P as PlotGeometry } from "../types-HEoq4Hki.mjs";
import { t as PlotTheme } from "../theme-eNlIKkvv.mjs";
import { PlotCanvasContext, PlotCanvasElement, PlotPath } from "./plot.mjs";

//#region src/canvas/image.d.ts
type ImageOptions = Readonly<{
  /** Default `'light'`. A canvas has no page colour, so the theme's colours must be concrete. */theme?: PlotTheme; /** Draw the legends below the plot. Default true. */
  legend?: boolean; /** Paint the theme's background. Default true. */
  background?: boolean;
}>;
/** An image's size in CSS pixels. */
type ImageSize = Readonly<{
  width: number;
  height: number;
}>;
/** An image's size: the plot, and the legend rows below it. Matches plotSvg's. */
declare function imageSize(geometry: PlotGeometry, options?: ImageOptions): ImageSize;
type PaintImageOptions = ImageOptions & Readonly<{
  pixelRatio?: number;
  makePath?: (d: string) => PlotPath;
}>;
/**
 * The whole chart as an image on any 2D context: the theme's background, the
 * plot, then its legends below, the same picture plotSvg draws. Size the
 * canvas to `imageSize` times the pixel ratio first, or use plotPng.
 */
declare function paintImage(ctx: PlotCanvasContext, geometry: PlotGeometry, options?: PaintImageOptions): void;
/** A canvas that encodes itself as a PNG, such as a browser's OffscreenCanvas. */
type PngCanvas = PlotCanvasElement & Readonly<{
  convertToBlob: (options: Readonly<{
    type: 'image/png';
  }>) => Promise<Readonly<{
    arrayBuffer: () => Promise<ArrayBuffer>;
  }>>;
}>;
/**
 * The chart as PNG bytes, painted on a canvas the caller supplies: in a
 * browser or worker, `new OffscreenCanvas(1, 1)`. foldkit-viz bundles no
 * rasteriser. In Bun, Node or Deno, paint with paintImage on a canvas library's
 * context and use its own encoder. An image over the size limits is refused
 * before the canvas is touched; output that is not a PNG of the painted size is
 * an error, never returned.
 */
declare function plotPng(geometry: PlotGeometry, canvas: PngCanvas, options?: PaintImageOptions): Promise<Uint8Array>;
//#endregion
export { ImageOptions, ImageSize, PaintImageOptions, PngCanvas, imageSize, paintImage, plotPng };