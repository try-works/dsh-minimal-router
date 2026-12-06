import { chartThemes } from "./chart/theme.mjs";
import { i as readable } from "./describe-_B8astfq.mjs";
//#region src/plot/legend.ts
const SWATCH = 10;
const SYMBOL = 12;
const BAR = 120;
const BANDS = 48;
/** Text width without a DOM: a generous average glyph width, so labels never overlap. */
const textWidth = (text, size) => text.length * size * .62;
const RGB = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/;
const HEX = /^#([0-9a-f]{6})$/i;
/** The channels of an `rgb(...)` or `#rrggbb` colour, or nothing for any other. */
function channels(colour) {
	const rgb = RGB.exec(colour);
	if (rgb !== null) return [
		Number(rgb[1]),
		Number(rgb[2]),
		Number(rgb[3])
	];
	const hex = HEX.exec(colour)?.[1];
	if (hex === void 0) return void 0;
	const channel = (at) => Number.parseInt(hex.slice(at, at + 2), 16);
	return [
		channel(0),
		channel(2),
		channel(4)
	];
}
/** The colour `t` of the way along evenly spaced stops, blended in RGB where both ends parse. */
function blend(stops, t) {
	const at = t * (stops.length - 1);
	const i = Math.min(stops.length - 2, Math.floor(at));
	const [from = "", to = ""] = [stops[i], stops[i + 1]];
	const [a, b] = [channels(from), channels(to)];
	if (a === void 0 || b === void 0) return at - i < .5 ? from : to;
	const mix = (k) => Math.round(a[k] + (b[k] - a[k]) * (at - i));
	return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
}
function layoutLegends(legends, frame) {
	if (legends.length === 0) return {
		height: 0,
		marks: []
	};
	const { left, top, width, labelSize } = frame;
	const row = labelSize + 10;
	const right = left + width;
	const marks = [];
	let y = top;
	let x = left;
	/** Room for an item `w` wide on this row, or a new row. */
	const place = (w) => {
		if (x > left && x + w > right) {
			x = left;
			y += row;
		}
		const at = x;
		x += w + 14;
		return at;
	};
	const middle = () => y + row / 2;
	const label = (text, title = false) => {
		const at = place(textWidth(text, labelSize));
		marks.push({
			kind: "label",
			x: at,
			y: middle(),
			text,
			title
		});
	};
	legends.forEach((legend, index) => {
		if (index > 0) {
			x = left;
			y += row;
		}
		if (legend.label !== "") label(legend.label, true);
		switch (legend.kind) {
			case "categorical":
				for (const entry of legend.entries) {
					const at = place(SWATCH + 6 + textWidth(entry.label, labelSize));
					marks.push({
						kind: "swatch",
						x: at,
						y: middle() - SWATCH / 2,
						size: SWATCH,
						color: entry.color
					});
					marks.push({
						kind: "label",
						x: at + SWATCH + 6,
						y: middle(),
						text: entry.label,
						title: false
					});
				}
				break;
			case "symbol":
				for (const entry of legend.entries) {
					const at = place(SYMBOL + 6 + textWidth(entry.label, labelSize));
					const centre = {
						kind: "symbol",
						x: at + SYMBOL / 2,
						y: middle(),
						path: entry.path
					};
					marks.push(entry.color === void 0 ? centre : {
						...centre,
						color: entry.color
					});
					marks.push({
						kind: "label",
						x: at + SYMBOL + 6,
						y: middle(),
						text: entry.label,
						title: false
					});
				}
				break;
			case "continuous": {
				const [lo, hi] = legend.domain.map(readable);
				label(lo ?? "");
				const at = place(BAR);
				const band = BAR / BANDS;
				for (let i = 0; i < BANDS; i += 1) marks.push({
					kind: "band",
					x: at + i * band,
					y: middle() - SWATCH / 2,
					width: band,
					height: SWATCH,
					color: legend.stops.length === 1 ? legend.stops[0] ?? "" : blend(legend.stops, i / (BANDS - 1))
				});
				label(hi ?? "");
				break;
			}
		}
	});
	return {
		height: y + row - top + 6,
		marks
	};
}
/** A standalone chart's legends: in rows below the plot, inside its side margins. */
const standaloneLegends = (geometry, labelSize) => layoutLegends(geometry.legends, {
	left: 8,
	top: geometry.height + 4,
	width: geometry.width - 16,
	labelSize
});
//#endregion
//#region src/plot/theme.ts
/** A theme name read from JSON or Python is a string; anything else is already a palette. */
const isThemeName = (theme) => typeof theme === "string";
/** The palette a theme names. An unknown name is an error, as a spec's unknown scheme is. */
function paletteOf(theme) {
	if (!isThemeName(theme)) return theme;
	const palette = chartThemes[theme];
	if (palette === void 0) throw new RangeError(`theme: "${theme}" is not one of ${Object.keys(chartThemes).join(", ")}`);
	return palette;
}
//#endregion
export { standaloneLegends as n, paletteOf as t };
