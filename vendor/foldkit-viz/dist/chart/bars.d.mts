import { a as ChartFrame, c as PlotBounds, n as AxisTick, s as Domain } from "../layout-Dxn4ZwCH.mjs";

//#region src/chart/bars.d.ts
type BarAccessors<T> = Readonly<{
  key: (datum: T, index: number) => string;
  category: (datum: T, index: number) => string;
  series: (datum: T, index: number) => string;
  value: (datum: T, index: number) => number;
}>;
type BarConfig = Readonly<{
  frame: ChartFrame;
  mode: 'grouped' | 'stacked';
  orientation: 'vertical' | 'horizontal';
  padding?: number;
  valueDomain?: Domain;
  tickCount?: number;
}>;
type BarRectangle<T> = Readonly<{
  datum: T;
  key: string;
  category: string;
  series: string;
  value: number;
  start: number;
  end: number;
  x: number;
  y: number;
  width: number;
  height: number;
}>;
type BarGeometry<T> = Readonly<{
  bars: ReadonlyArray<BarRectangle<T>>;
  categories: ReadonlyArray<Readonly<{
    key: string;
    position: number;
  }>>;
  series: ReadonlyArray<string>;
  ticks: ReadonlyArray<AxisTick>;
  domain: Domain;
  plot: PlotBounds;
  baseline: number;
  frame: ChartFrame;
}>;
/** Nested band scales follow d3-main/d3-scale/src/band.js.
 * Stacking uses d3-shape's zero-baseline accumulation, separated by sign
 * (d3-main/d3-shape/src/offset/diverging.js). No rendering or colour policy.
 * Duplicate category/series pairs are rejected: aggregate your rows explicitly.
 */
declare function barGeometry<T>(data: ReadonlyArray<T>, accessors: BarAccessors<T>, config: BarConfig): BarGeometry<T>;
//#endregion
export { BarAccessors, BarConfig, BarGeometry, BarRectangle, barGeometry };