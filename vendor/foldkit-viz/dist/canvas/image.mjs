import { paintPlot } from "./plot.mjs";
import { n as standaloneLegends, t as paletteOf } from "../theme-pK_AY5um.mjs";
//#region src/canvas/image.ts
/**
* A compiled plot as a whole image (ADR 0037): the theme's background, the
* plot, and its legends below, the picture plotSvg draws, painted on any 2D
* context with canvas/plot's painter. `plotPng` encodes one through a canvas
* the caller supplies; foldkit-viz bundles no rasteriser.
*/
function fillRect(ctx, x, y, width, height, colour) {
	ctx.beginPath();
	ctx.rect(x, y, width, height);
	ctx.fillStyle = colour;
	ctx.fill();
}
const platformPath = (d) => new Path2D(d);
/** An image's size: the plot, and the legend rows below it. Matches plotSvg's. */
function imageSize(geometry, options = {}) {
	const legends = options.legend === false ? 0 : standaloneLegends(geometry, paletteOf(options.theme ?? "light").labelSize).height;
	return {
		width: geometry.width,
		height: geometry.height + legends
	};
}
function paintLegends(ctx, layout, colors, font, labelSize, makePath) {
	for (const mark of layout.marks) switch (mark.kind) {
		case "swatch":
			fillRect(ctx, mark.x, mark.y, mark.size, mark.size, mark.color);
			break;
		case "band":
			fillRect(ctx, mark.x, mark.y, mark.width + .5, mark.height, mark.color);
			break;
		case "symbol":
			ctx.save();
			ctx.translate(mark.x, mark.y);
			ctx.fillStyle = mark.color ?? colors.current;
			ctx.fill(makePath(mark.path));
			ctx.restore();
			break;
		case "label":
			ctx.font = `${mark.title ? "600 " : ""}${labelSize}px ${font}`;
			ctx.fillStyle = colors.text;
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(mark.text, mark.x, mark.y);
			break;
	}
}
/**
* The whole chart as an image on any 2D context: the theme's background, the
* plot, then its legends below, the same picture plotSvg draws. Size the
* canvas to `imageSize` times the pixel ratio first, or use plotPng.
*/
function paintImage(ctx, geometry, options = {}) {
	const palette = paletteOf(options.theme ?? "light");
	if (palette.text === "currentColor") throw new RangeError("a canvas has no page colour to inherit; choose a theme such as \"light\"");
	const ratio = options.pixelRatio ?? 1;
	const makePath = options.makePath ?? platformPath;
	const colors = {
		current: palette.text,
		text: palette.text,
		mutedText: palette.mutedText,
		grid: palette.grid,
		axis: palette.axis
	};
	const background = options.background === false ? void 0 : palette.background;
	const { width, height } = imageSize(geometry, options);
	ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
	if (background !== void 0) fillRect(ctx, 0, 0, width, height, background);
	const plotOptions = {
		pixelRatio: ratio,
		colors,
		fontFamily: palette.fontFamily,
		labelSize: palette.labelSize,
		makePath
	};
	paintPlot(ctx, geometry, background === void 0 ? plotOptions : {
		...plotOptions,
		background
	});
	if (options.legend !== false) paintLegends(ctx, standaloneLegends(geometry, palette.labelSize), colors, palette.fontFamily, palette.labelSize, makePath);
}
/** The largest image plotPng paints: 16,384 pixels a side and 16.7 million in all, within every browser's canvas limits. */
const MAX_SIDE = 16384;
const MAX_PIXELS = 16777216;
const PNG_SIGNATURE = [
	137,
	80,
	78,
	71,
	13,
	10,
	26,
	10
];
/**
* The chart as PNG bytes, painted on a canvas the caller supplies: in a
* browser or worker, `new OffscreenCanvas(1, 1)`. foldkit-viz bundles no
* rasteriser. In Bun, Node or Deno, paint with paintImage on a canvas library's
* context and use its own encoder. An image over the size limits is refused
* before the canvas is touched; output that is not a PNG of the painted size is
* an error, never returned.
*/
async function plotPng(geometry, canvas, options = {}) {
	const ratio = options.pixelRatio ?? 1;
	if (!Number.isFinite(ratio) || ratio <= 0) throw new RangeError(`pixelRatio must be a positive number, not ${ratio}`);
	const size = imageSize(geometry, options);
	const width = Math.ceil(size.width * ratio);
	const height = Math.ceil(size.height * ratio);
	if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) throw new RangeError(`a ${width}×${height} image is over the ${MAX_SIDE}-pixel side or ${MAX_PIXELS}-pixel limit; lower pixelRatio`);
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (ctx === null) throw new RangeError("the canvas has no 2D context");
	paintImage(ctx, geometry, {
		...options,
		pixelRatio: ratio
	});
	const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
	if (bytes.length < 24 || PNG_SIGNATURE.some((byte, i) => bytes[i] !== byte)) throw new RangeError("the canvas encoded something that is not a PNG");
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const [encodedWidth, encodedHeight] = [view.getUint32(16), view.getUint32(20)];
	if (encodedWidth !== width || encodedHeight !== height) throw new RangeError(`the canvas encoded a ${encodedWidth}×${encodedHeight} PNG, not ${width}×${height}`);
	return bytes;
}
//#endregion
export { imageSize, paintImage, plotPng };
