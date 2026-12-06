import { i as ThemeName } from "./theme-B_5IRN3Z.mjs";
import { r as PlotPalette } from "./render-BOEVpEs9.mjs";

//#region src/plot/theme.d.ts
/** A theme by name, such as `'dark'`, or any palette, such as a ChartTheme or `currentColorPalette`. */
type PlotTheme = ThemeName | PlotPalette;
/** The palette a theme names. An unknown name is an error, as a spec's unknown scheme is. */
declare function paletteOf(theme: PlotTheme): PlotPalette;
//#endregion
export { paletteOf as n, PlotTheme as t };