import { i as finiteCoordinate } from "../layout-C-Vjspnw.mjs";
import { symbolPath } from "../shape/symbol.mjs";
import { hexagonPath } from "../math/bin2d.mjs";
import { t as chartKey } from "../keyboard-event-rjS7jCbm.mjs";
import { Schema } from "effect";
//#region src/effect-ui/cartesian.ts
const isChartKeyEvent = Schema.is(Schema.Struct({
	key: Schema.String,
	ctrl: Schema.Boolean,
	alt: Schema.Boolean,
	meta: Schema.Boolean,
	composing: Schema.Boolean,
	editable: Schema.Boolean
}));
/** Draw the SVG shell around caller-owned Cartesian layers and interaction. */
function chartFrame(h, { layout: { frame }, title, description, theme, interactive, onMount, onKeyDown }, children) {
	const svg = h.el("svg").attrs({
		class: "chart-frame",
		viewBox: `0 0 ${frame.width} ${frame.height}`,
		width: "100%",
		height: String(frame.height),
		role: "img",
		tabindex: interactive || onKeyDown !== void 0 ? "0" : void 0,
		"aria-label": `${title}. ${description}`,
		style: `display:block;background:${theme.background};color:${theme.text};font-family:${theme.fontFamily}`
	});
	const focusable = onKeyDown === void 0 ? svg : svg.on("keydown", (payload) => {
		if (!isChartKeyEvent(payload)) return void 0;
		const key = chartKey(payload);
		return key === void 0 ? void 0 : onKeyDown(key);
	}, { preventDefault: true });
	return (onMount === void 0 ? focusable : focusable.onMount(onMount)).children(h.el("title").children(title), h.el("desc").children(description), ...children);
}
const line = (h, x1, y1, x2, y2, stroke) => h.el("line").attrs({
	x1: String(x1),
	y1: String(y1),
	x2: String(x2),
	y2: String(y2),
	stroke
}).children();
const text = (h, x, y, anchor, value, fill) => h.el("text").attrs({
	x: String(x),
	y: String(y),
	"text-anchor": anchor,
	fill
}).children(value);
function grid(h, { layout: { plot }, xTicks, yTicks, theme }) {
	return h.el("g").attrs({
		class: "chart-grid",
		stroke: theme.grid,
		"stroke-width": "1",
		"aria-hidden": "true"
	}).children(...xTicks.map(({ position }) => line(h, position, plot.top, position, plot.bottom)), ...yTicks.map(({ position }) => line(h, plot.left, position, plot.right, position)));
}
function axis(h, { layout: { plot, frame }, orientation, ticks, label, format, theme }) {
	const bottom = orientation === "bottom";
	return h.el("g").attrs({
		class: `chart-axis chart-axis-${orientation}`,
		fill: theme.mutedText,
		"font-size": String(theme.labelSize)
	}).children(line(h, plot.left, bottom ? plot.bottom : plot.top, bottom ? plot.right : plot.left, plot.bottom, theme.axis), ...ticks.map((tick) => text(h, bottom ? tick.position : plot.left - 8, bottom ? plot.bottom + theme.labelSize + 8 : tick.position + 4, bottom ? "middle" : "end", format?.(tick.value) ?? tick.label ?? String(tick.value))), text(h, bottom ? (plot.left + plot.right) / 2 : plot.left, bottom ? frame.height - 8 : Math.max(theme.labelSize, plot.top - 10), bottom ? "middle" : "start", label, theme.text));
}
function dataTable(h, { caption, headers, rows }) {
	return h.table.class("chart-data-table").children(h.caption(caption), h.thead(h.tr(...headers.map((header) => h.th.attr("scope", "col").children(header)))), h.tbody(...rows.map((row) => h.tr(...row.map((value) => h.td(value))))));
}
/** Draws a projected line using the resolved series style. */
function lineSeries(h, { path, style }) {
	return h.el("path").attrs({
		class: "chart-line-series",
		d: path,
		fill: "none",
		stroke: style.stroke,
		"stroke-width": String(style.strokeWidth),
		"stroke-dasharray": style.dashPattern,
		opacity: String(style.opacity),
		"stroke-linejoin": "round",
		"stroke-linecap": "round"
	});
}
/** Draws keyed symbols without creating a tab stop for every datum. */
function pointSeries(h, { points, styleFor, labelFor, activeKey, onInspect }) {
	return h.el("g").attr("class", "chart-point-series").children(points.map((point) => {
		const style = styleFor(point);
		const active = point.key === activeKey;
		const radius = style.pointRadius + (active ? 2 : 0);
		const path = h.el("path").key(point.key).attrs({
			"data-symbol": style.symbol,
			transform: `translate(${point.x},${point.y})`,
			d: symbolPath(style.symbol, Math.PI * radius * radius),
			fill: style.fill,
			stroke: active ? "currentColor" : style.stroke,
			"stroke-width": String(style.strokeWidth),
			opacity: String(style.opacity),
			"aria-label": labelFor(point.datum)
		});
		if (onInspect === void 0) return path;
		return path.attr("style", "cursor:pointer").on("pointerenter", () => onInspect(point.key)).on("click", () => onInspect(point.key));
	}));
}
/** Draws hexagonal bins at their projected centres with native SVG tooltips. */
function hexSeries(h, { bins, radius, fillFor, labelFor }) {
	const d = hexagonPath(radius);
	return h.el("g").attr("class", "chart-hex-series").children(bins.map((bin) => {
		const label = labelFor(bin);
		return h.el("path").key(`${bin.x},${bin.y}`).attrs({
			transform: `translate(${bin.x},${bin.y})`,
			d,
			fill: fillFor(bin),
			"aria-label": label
		}).children(h.el("title").children(label));
	}));
}
/** Renders histogram bins with their source interval and count available to the host. */
function barSeries(h, { bins, styleFor, labelFor }) {
	return h.el("g").attr("class", "chart-bar-series").children(bins.map((bin) => {
		const style = styleFor(bin);
		return h.el("rect").key(bin.key).attrs({
			x: String(bin.x),
			y: String(bin.y),
			width: String(bin.width),
			height: String(bin.height),
			fill: style.fill,
			stroke: style.stroke,
			"stroke-width": String(style.strokeWidth),
			opacity: String(style.opacity),
			"aria-label": labelFor(bin)
		});
	}));
}
/** Renders titled heatmap cells and reports the keys of inspected cells. */
function cellSeries(h, { cells, fillFor, labelFor, activeKey, onInspect }) {
	return h.el("g").attr("class", "chart-cell-series").children(cells.map((cell) => {
		const label = labelFor(cell.datum);
		const active = cell.key === activeKey;
		const rect = h.el("rect").key(cell.key).attrs({
			x: String(cell.x),
			y: String(cell.y),
			width: String(cell.width),
			height: String(cell.height),
			fill: fillFor(cell),
			stroke: active ? "currentColor" : void 0,
			"stroke-width": active ? "2" : void 0,
			"aria-label": label
		}).children(h.el("title").children(label));
		if (onInspect === void 0) return rect;
		return rect.on("pointerenter", () => onInspect(cell.key)).on("click", () => onInspect(cell.key));
	}));
}
/** Draws a labelled rule on the same scale as the marks. */
function annotation(h, { layout, axis, value, label, style }) {
	const { plot } = layout;
	const horizontal = axis === "y";
	const position = finiteCoordinate(horizontal ? layout.y(value) : layout.x(value));
	const x = horizontal ? plot.left : position;
	const y = horizontal ? position : plot.top;
	const rule = h.el("line").attrs({
		x1: String(x),
		y1: String(y),
		x2: String(horizontal ? plot.right : position),
		y2: String(horizontal ? position : plot.bottom),
		stroke: style.stroke,
		"stroke-width": String(style.strokeWidth),
		"stroke-dasharray": style.dashPattern,
		opacity: String(style.opacity)
	});
	const caption = h.el("text").attrs({
		x: String(x + 4),
		y: String(y - 6),
		"font-size": "12"
	}).children(label);
	return h.el("g").attrs({
		class: "chart-annotation",
		"aria-label": label,
		fill: style.stroke
	}).children(rule, caption);
}
/** Draws an inspected point's tooltip from the original datum. */
function tooltip(h, { point, style, theme, render }) {
	const { datum, x, y, key } = point;
	if (render) return render({
		datum,
		x,
		y,
		style
	}, h);
	const width = Math.max(48, key.length * theme.labelSize * .65 + 28);
	const top = y - theme.labelSize - 28;
	const height = theme.labelSize + 16;
	const surface = h.el("rect").attrs({
		x: String(x - width / 2),
		y: String(top),
		width: String(width),
		height: String(height),
		rx: "4",
		fill: theme.tooltipBackground
	});
	const dot = h.el("circle").attrs({
		cx: String(x - width / 2 + 10),
		cy: String(top + height / 2),
		r: "3",
		fill: style.fill,
		opacity: String(style.opacity)
	});
	const label = h.el("text").attrs({
		x: String(x + 6),
		y: String(top + theme.labelSize + 3),
		"text-anchor": "middle",
		fill: theme.tooltipText,
		"font-size": String(theme.labelSize)
	}).children(key);
	return h.el("g").attrs({
		class: "chart-tooltip",
		style: "pointer-events:none"
	}).children(surface, dot, label);
}
/** Renders shape and colour swatches with text labels. */
function legend(h, { entries, theme }) {
	return h.ul.class("chart-legend").style({
		display: "flex",
		flexWrap: "wrap",
		gap: "16px",
		padding: "0",
		margin: "12px 0",
		listStyle: "none",
		color: theme.text,
		fontFamily: theme.fontFamily,
		fontSize: `${theme.labelSize}px`
	}).children(entries.map(({ key, label, style }) => {
		const symbol = h.el("path").attrs({
			"data-symbol": style.symbol,
			d: symbolPath(style.symbol, 64),
			fill: style.fill,
			stroke: style.stroke,
			"stroke-width": String(style.strokeWidth),
			opacity: String(style.opacity)
		});
		const swatch = h.el("svg").attrs({
			width: "20",
			height: "20",
			viewBox: "-10 -10 20 20",
			"aria-hidden": "true"
		}).children(symbol);
		return h.li.key(key).style({
			display: "flex",
			alignItems: "center",
			gap: "6px"
		}).children(swatch, label);
	}));
}
//#endregion
export { annotation, axis, barSeries, cellSeries, chartFrame, dataTable, grid, hexSeries, legend, lineSeries, pointSeries, tooltip };
