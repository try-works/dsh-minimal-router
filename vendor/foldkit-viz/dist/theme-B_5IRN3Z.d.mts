import { n as SymbolType } from "./symbol-D3sPTaiB.mjs";

//#region src/chart/theme.d.ts
type SeriesStyle = Readonly<{
  stroke: string;
  fill: string;
  opacity: number;
  strokeWidth: number;
  pointRadius: number;
  symbol: SymbolType;
  dashPattern: string;
}>;
type ChartTheme = Readonly<{
  background: string;
  text: string;
  mutedText: string;
  grid: string;
  axis: string;
  focus: string;
  selection: string;
  tooltipBackground: string;
  tooltipText: string;
  fontFamily: string;
  labelSize: number;
  series: SeriesStyle;
}>;
declare const lightTheme: ChartTheme;
declare const darkTheme: ChartTheme;
/**
 * Black on white at WCAG AAA: text and tick labels at 7:1 or more, axes and
 * focus at 4.5:1, a grid a reader can follow, larger labels and heavier marks.
 */
declare const highContrastLightTheme: ChartTheme;
/** White on black at WCAG AAA, as `highContrastLightTheme`, with a yellow focus ring. */
declare const highContrastDarkTheme: ChartTheme;
/** The themes by name, for a theme chosen in JSON, Python or a notebook. */
type ThemeName = 'light' | 'dark' | 'high-contrast-light' | 'high-contrast-dark';
declare const chartThemes: {
  readonly light: Readonly<{
    background: string;
    text: string;
    mutedText: string;
    grid: string;
    axis: string;
    focus: string;
    selection: string;
    tooltipBackground: string;
    tooltipText: string;
    fontFamily: string;
    labelSize: number;
    series: SeriesStyle;
  }>;
  readonly dark: Readonly<{
    background: string;
    text: string;
    mutedText: string;
    grid: string;
    axis: string;
    focus: string;
    selection: string;
    tooltipBackground: string;
    tooltipText: string;
    fontFamily: string;
    labelSize: number;
    series: SeriesStyle;
  }>;
  readonly 'high-contrast-light': Readonly<{
    background: string;
    text: string;
    mutedText: string;
    grid: string;
    axis: string;
    focus: string;
    selection: string;
    tooltipBackground: string;
    tooltipText: string;
    fontFamily: string;
    labelSize: number;
    series: SeriesStyle;
  }>;
  readonly 'high-contrast-dark': Readonly<{
    background: string;
    text: string;
    mutedText: string;
    grid: string;
    axis: string;
    focus: string;
    selection: string;
    tooltipBackground: string;
    tooltipText: string;
    fontFamily: string;
    labelSize: number;
    series: SeriesStyle;
  }>;
};
/** Paint is opaque CSS. Opacity and size are separately validated numeric fields. */
declare function resolveSeriesStyle(theme: ChartTheme, chart: Partial<SeriesStyle>, series: Partial<SeriesStyle>, datum: Partial<SeriesStyle>): SeriesStyle;
/** Construct once from a stable series domain; duplicate IDs do not consume colours. */
declare function createSeriesStyles(domain: ReadonlyArray<string>, palette: ReadonlyArray<string>, overrides?: ReadonlyMap<string, Partial<SeriesStyle>>): ReadonlyMap<string, SeriesStyle>;
type ChartThemeProperty = '--chart-background' | '--chart-text' | '--chart-muted-text' | '--chart-grid' | '--chart-axis' | '--chart-focus' | '--chart-selection' | '--chart-tooltip-background' | '--chart-tooltip-text' | '--chart-font-family' | '--chart-label-size';
declare function themeProperties(theme: ChartTheme): {
  '--chart-background': string;
  '--chart-text': string;
  '--chart-muted-text': string;
  '--chart-grid': string;
  '--chart-axis': string;
  '--chart-focus': string;
  '--chart-selection': string;
  '--chart-tooltip-background': string;
  '--chart-tooltip-text': string;
  '--chart-font-family': string;
  '--chart-label-size': string;
};
//#endregion
export { chartThemes as a, highContrastDarkTheme as c, resolveSeriesStyle as d, themeProperties as f, ThemeName as i, highContrastLightTheme as l, ChartThemeProperty as n, createSeriesStyles as o, SeriesStyle as r, darkTheme as s, ChartTheme as t, lightTheme as u };