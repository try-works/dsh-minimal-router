import { a as plotExtras, i as overlayMarks, n as descriptionOf, o as plotFigure, t as currentColorPalette } from "../render-DD0MrdJI.mjs";
//#region src/effect-ui/plot.ts
function builder(h) {
	const attribute = (name) => (value) => (node) => node.attr(name, value);
	const element = (tag) => (attributes, children) => attributes.reduce((node, apply) => apply(node), h.el(tag)).children(...children);
	return {
		caption: element("caption"),
		circle: element("circle"),
		desc: element("desc"),
		div: element("div"),
		figure: element("figure"),
		g: element("g"),
		li: element("li"),
		line: element("line"),
		path: element("path"),
		rect: element("rect"),
		span: element("span"),
		svg: element("svg"),
		table: element("table"),
		tbody: element("tbody"),
		td: element("td"),
		text: element("text"),
		th: element("th"),
		thead: element("thead"),
		title: element("title"),
		tr: element("tr"),
		ul: element("ul"),
		AriaLabel: attribute("aria-label"),
		Class: attribute("class"),
		Cx: attribute("cx"),
		Cy: attribute("cy"),
		D: attribute("d"),
		Fill: attribute("fill"),
		FillOpacity: attribute("fill-opacity"),
		FontSize: attribute("font-size"),
		FontWeight: attribute("font-weight"),
		Height: attribute("height"),
		Key: (value) => (node) => node.key(value),
		Opacity: attribute("opacity"),
		Overflow: attribute("overflow"),
		R: attribute("r"),
		Role: attribute("role"),
		Stroke: attribute("stroke"),
		StrokeDasharray: attribute("stroke-dasharray"),
		StrokeOpacity: attribute("stroke-opacity"),
		StrokeWidth: attribute("stroke-width"),
		TextAnchor: attribute("text-anchor"),
		Transform: attribute("transform"),
		ViewBox: attribute("viewBox"),
		Width: attribute("width"),
		X: attribute("x"),
		X1: attribute("x1"),
		X2: attribute("x2"),
		Y: attribute("y"),
		Y1: attribute("y1"),
		Y2: attribute("y2"),
		AriaHidden: (value) => attribute("aria-hidden")(String(value)),
		Attribute: (name, value) => attribute(name)(value),
		Style: (value) => attribute("style")(Object.entries(value).map(([property, setting]) => property + ":" + setting).join(";"))
	};
}
/** Renders shared Viz geometry as an Effect UI SVG figure with optional data tables. */
function plotChart(h, geometry, options = {}) {
	return plotFigure(builder(h), geometry, options);
}
/** Keeps the painted canvas and optional GPU layer intact while SVG overlays change. */
function plotCanvas(h, geometry, options) {
	const draw = builder(h);
	const palette = options.palette ?? currentColorPalette;
	const overlay = options.overlay === void 0 ? [] : overlayMarks(draw, geometry, options.overlay);
	const label = [geometry.title, descriptionOf(geometry, options)].filter(Boolean).join(". ");
	const { pointsLayer } = options;
	return h.figure.class("plot plot-canvas").style({
		margin: "0",
		fontFamily: palette.fontFamily
	}).children(h.div.style({
		position: "relative",
		width: "100%",
		maxWidth: `${geometry.width}px`
	}).children(h.canvas.key(options.key).attrs({
		role: "img",
		"aria-label": label || void 0
	}).style({
		display: "block",
		width: "100%",
		height: "auto",
		aspectRatio: `${geometry.width} / ${geometry.height}`
	}).onMount(options.onMount).children(), pointsLayer !== void 0 && h.canvas.key(pointsLayer.key).class("plot-points").attr("aria-hidden", "true").style({
		position: "absolute",
		inset: "0",
		width: "100%",
		height: "100%",
		pointerEvents: "none"
	}).onMount(pointsLayer.onMount).children(), h.el("svg").attrs({
		class: "plot-canvas-overlay",
		viewBox: `0 0 ${geometry.width} ${geometry.height}`,
		"aria-hidden": "true",
		style: "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible"
	}).children(...overlay)), ...plotExtras(draw, geometry, {
		...options,
		palette
	}));
}
//#endregion
export { currentColorPalette, plotCanvas, plotChart };
