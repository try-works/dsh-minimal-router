import { P as PlotGeometry } from "../types-HEoq4Hki.mjs";

//#region src/webgl/points.d.ts
/**
 * Dense dot marks drawn on the GPU (ADR 0037). A layer uploads each packed
 * graphic's positions, radii, colour indices and palette once; a highlight
 * then uploads one byte per point and redraws, so brushing a million points
 * repaints within a frame. Everything else (grid, axes, text, other marks)
 * stays on a 2D canvas beneath, painted by canvas/plot with `points: false`.
 *
 * Framework-free and listener-free: the caller owns the canvas, its size
 * (the plot's size times the pixel ratio) and when to draw. Every point
 * blends over those beneath, as sparse dots do, so overlaps shade by density;
 * canvas/plot and SVG fill each colour group in a few paths, where overlaps
 * stack less.
 */
/** Opaque WebGL objects. */
interface GlShader {}
interface GlProgram {}
interface GlBuffer {}
interface GlTexture {}
interface GlUniformLocation {}
/** The slice of a WebGL (1 or 2) context the layer uses, so foldkit-viz needs no DOM types. */
type PointsGl = Readonly<{
  ARRAY_BUFFER: number;
  STATIC_DRAW: number;
  DYNAMIC_DRAW: number;
  FLOAT: number;
  UNSIGNED_BYTE: number;
  UNSIGNED_SHORT: number;
  POINTS: number;
  VERTEX_SHADER: number;
  FRAGMENT_SHADER: number;
  COMPILE_STATUS: number;
  LINK_STATUS: number;
  BLEND: number;
  SCISSOR_TEST: number;
  ONE: number;
  ONE_MINUS_SRC_ALPHA: number;
  COLOR_BUFFER_BIT: number;
  TEXTURE_2D: number;
  TEXTURE0: number;
  RGBA: number;
  NEAREST: number;
  CLAMP_TO_EDGE: number;
  TEXTURE_MIN_FILTER: number;
  TEXTURE_MAG_FILTER: number;
  TEXTURE_WRAP_S: number;
  TEXTURE_WRAP_T: number;
}> & {
  createShader(type: number): GlShader | null;
  shaderSource(shader: GlShader, source: string): void;
  compileShader(shader: GlShader): void; /** COMPILE_STATUS, a boolean. */
  getShaderParameter(shader: GlShader, name: number): boolean;
  getShaderInfoLog(shader: GlShader): string | null;
  deleteShader(shader: GlShader | null): void;
  createProgram(): GlProgram | null;
  attachShader(program: GlProgram, shader: GlShader): void;
  linkProgram(program: GlProgram): void; /** LINK_STATUS, a boolean. */
  getProgramParameter(program: GlProgram, name: number): boolean;
  getProgramInfoLog(program: GlProgram): string | null;
  useProgram(program: GlProgram | null): void;
  deleteProgram(program: GlProgram | null): void;
  createBuffer(): GlBuffer | null;
  bindBuffer(target: number, buffer: GlBuffer | null): void;
  bufferData(target: number, data: Float32Array | Uint16Array | Uint8Array, usage: number): void;
  bufferSubData(target: number, offset: number, data: Float32Array | Uint16Array | Uint8Array): void;
  deleteBuffer(buffer: GlBuffer | null): void;
  getAttribLocation(program: GlProgram, name: string): number;
  enableVertexAttribArray(index: number): void;
  disableVertexAttribArray(index: number): void;
  vertexAttribPointer(index: number, size: number, type: number, normalized: boolean, stride: number, offset: number): void;
  vertexAttrib1f(index: number, value: number): void;
  getUniformLocation(program: GlProgram, name: string): GlUniformLocation | null;
  uniform1f(location: GlUniformLocation | null, x: number): void;
  uniform1i(location: GlUniformLocation | null, x: number): void;
  uniform2f(location: GlUniformLocation | null, x: number, y: number): void;
  createTexture(): GlTexture | null;
  bindTexture(target: number, texture: GlTexture | null): void;
  activeTexture(unit: number): void;
  texParameteri(target: number, name: number, value: number): void;
  texImage2D(target: number, level: number, internalFormat: number, width: number, height: number, border: number, format: number, type: number, pixels: Uint8Array | null): void;
  deleteTexture(texture: GlTexture | null): void;
  viewport(x: number, y: number, width: number, height: number): void;
  clearColor(r: number, g: number, b: number, a: number): void;
  clear(mask: number): void;
  enable(capability: number): void;
  disable(capability: number): void;
  blendFunc(source: number, destination: number): void;
  scissor(x: number, y: number, width: number, height: number): void;
  drawArrays(mode: number, first: number, count: number): void;
};
type PointsLayerOptions = Readonly<{
  /** Device pixels per CSS pixel. The canvas must be the plot's size times this. Default 1. */pixelRatio?: number; /** The colour for points painted `currentColor`: a GPU layer has no page colour. */
  current?: string;
}>;
type PointsLayer = Readonly<{
  /**
   * Uploads the dimmed flags of geometry restyled by highlightPoints from the
   * geometry this layer was made with; no highlight clears them. Call draw after.
   */
  highlight: (geometry: PlotGeometry) => void;
  /**
   * Takes geometry grown by appendPoints from this layer's: uploads only the
   * new points while the buffers have room, doubling them when they do not.
   * The dimmed flags follow the geometry, which appendPoints leaves unhighlighted.
   */
  append: (geometry: PlotGeometry) => void; /** Clears the canvas and draws every point: dimmed ones first, highlighted on top. */
  draw: () => void; /** Releases the buffers, textures and program. */
  dispose: () => void;
}>;
/** A colour as 0–255 RGBA, from hex, rgb() or rgba(): what a GPU palette needs, read without a DOM. */
declare function parseColour(colour: string): readonly [number, number, number, number];
declare function pointsLayer(gl: PointsGl, geometry: PlotGeometry, options?: PointsLayerOptions): PointsLayer;
//#endregion
export { GlBuffer, GlProgram, GlShader, GlTexture, GlUniformLocation, PointsGl, PointsLayer, PointsLayerOptions, parseColour, pointsLayer };