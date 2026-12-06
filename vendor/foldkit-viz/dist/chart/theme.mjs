//#region src/chart/theme.ts
const defaultSeries = {
	stroke: "#2563eb",
	fill: "#2563eb",
	opacity: 1,
	strokeWidth: 2,
	pointRadius: 4,
	symbol: "circle",
	dashPattern: ""
};
const lightTheme = {
	background: "#ffffff",
	text: "#172033",
	mutedText: "#566176",
	grid: "#e1e6ef",
	axis: "#8793a8",
	focus: "#2563eb",
	selection: "#172033",
	tooltipBackground: "#172033",
	tooltipText: "#ffffff",
	fontFamily: "system-ui, sans-serif",
	labelSize: 12,
	series: defaultSeries
};
const darkTheme = {
	background: "#111722",
	text: "#edf2fc",
	mutedText: "#a2b0c6",
	grid: "#2d384b",
	axis: "#71829f",
	focus: "#8fbaff",
	selection: "#ffffff",
	tooltipBackground: "#edf2fc",
	tooltipText: "#111722",
	fontFamily: "system-ui, sans-serif",
	labelSize: 12,
	series: {
		...defaultSeries,
		stroke: "#8fbaff",
		fill: "#8fbaff"
	}
};
/**
* Black on white at WCAG AAA: text and tick labels at 7:1 or more, axes and
* focus at 4.5:1, a grid a reader can follow, larger labels and heavier marks.
*/
const highContrastLightTheme = {
	background: "#ffffff",
	text: "#000000",
	mutedText: "#24292f",
	grid: "#a4adb8",
	axis: "#3d4450",
	focus: "#0a3fbf",
	selection: "#000000",
	tooltipBackground: "#000000",
	tooltipText: "#ffffff",
	fontFamily: "system-ui, sans-serif",
	labelSize: 13,
	series: {
		...defaultSeries,
		stroke: "#0a3fbf",
		fill: "#0a3fbf",
		strokeWidth: 3,
		pointRadius: 5
	}
};
/** White on black at WCAG AAA, as `highContrastLightTheme`, with a yellow focus ring. */
const highContrastDarkTheme = {
	background: "#000000",
	text: "#ffffff",
	mutedText: "#e6edf3",
	grid: "#5c6570",
	axis: "#c9d1d9",
	focus: "#ffd60a",
	selection: "#ffffff",
	tooltipBackground: "#ffffff",
	tooltipText: "#000000",
	fontFamily: "system-ui, sans-serif",
	labelSize: 13,
	series: {
		...defaultSeries,
		stroke: "#7cc4ff",
		fill: "#7cc4ff",
		strokeWidth: 3,
		pointRadius: 5
	}
};
const chartThemes = {
	light: lightTheme,
	dark: darkTheme,
	"high-contrast-light": highContrastLightTheme,
	"high-contrast-dark": highContrastDarkTheme
};
/** Paint is opaque CSS. Opacity and size are separately validated numeric fields. */
function resolveSeriesStyle(theme, chart, series, datum) {
	const style = {
		...defaultSeries,
		...theme.series,
		...chart,
		...series,
		...datum
	};
	if (!Number.isFinite(style.opacity) || style.opacity < 0 || style.opacity > 1) throw new RangeError("Series opacity must be between zero and one");
	if (!Number.isFinite(style.strokeWidth) || style.strokeWidth < 0 || !Number.isFinite(style.pointRadius) || style.pointRadius < 0) throw new RangeError("Series stroke width and point radius must be finite non-negative sizes");
	return style;
}
/** Construct once from a stable series domain; duplicate IDs do not consume colours. */
function createSeriesStyles(domain, palette, overrides = /* @__PURE__ */ new Map()) {
	if (palette.length === 0) throw new RangeError("Series palette must contain at least one paint");
	const styles = /* @__PURE__ */ new Map();
	for (const key of domain) {
		if (styles.has(key)) continue;
		const paint = palette[styles.size % palette.length];
		if (paint === void 0) throw new RangeError("Series palette contains a missing paint");
		styles.set(key, resolveSeriesStyle(lightTheme, {
			stroke: paint,
			fill: paint
		}, overrides.get(key) ?? {}, {}));
	}
	return styles;
}
function themeProperties(theme) {
	return {
		"--chart-background": theme.background,
		"--chart-text": theme.text,
		"--chart-muted-text": theme.mutedText,
		"--chart-grid": theme.grid,
		"--chart-axis": theme.axis,
		"--chart-focus": theme.focus,
		"--chart-selection": theme.selection,
		"--chart-tooltip-background": theme.tooltipBackground,
		"--chart-tooltip-text": theme.tooltipText,
		"--chart-font-family": theme.fontFamily,
		"--chart-label-size": `${theme.labelSize}px`
	};
}
//#endregion
export { chartThemes, createSeriesStyles, darkTheme, highContrastDarkTheme, highContrastLightTheme, lightTheme, resolveSeriesStyle, themeProperties };
