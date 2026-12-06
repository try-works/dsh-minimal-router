import { a as ChartFrame, i as CartesianLayout, n as AxisTick, r as CartesianConfig, s as Domain } from "./layout-Dxn4ZwCH.mjs";
import { t as CurveType } from "./line-B_c_0yO9.mjs";

//#region src/chart/geometry.d.ts
type DatumAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  y: (datum: T, index: number) => number;
  datumKey: (datum: T, index: number) => string;
  seriesKey: (datum: T, index: number) => string;
}>;
type ProjectedDatum<T> = Readonly<{
  datum: T;
  key: string;
  seriesKey: string;
  x: number;
  y: number;
}>;
type ScatterGeometry<T> = Readonly<{
  layout: CartesianLayout;
  points: ReadonlyArray<ProjectedDatum<T>>;
  xTicks: ReadonlyArray<AxisTick>;
  yTicks: ReadonlyArray<AxisTick>;
}>;
type LineGeometry<T> = ScatterGeometry<T> & Readonly<{
  series: ReadonlyArray<Readonly<{
    key: string;
    path: string;
    points: ReadonlyArray<ProjectedDatum<T>>;
  }>>;
}>;
type LineGeometryConfig<T> = CartesianConfig & Readonly<{
  curve?: CurveType;
  defined?: (datum: T, index: number) => boolean;
}>;
declare function scatterGeometry<T>(data: ReadonlyArray<T>, accessors: DatumAccessors<T>, config: CartesianConfig): ScatterGeometry<T>;
declare function lineGeometry<T>(data: ReadonlyArray<T>, accessors: DatumAccessors<T>, config: LineGeometryConfig<T>): LineGeometry<T>;
type HistogramConfig = Readonly<{
  frame: ChartFrame;
  domain?: Domain;
  gap?: number;
  xTickCount?: number;
  yTickCount?: number;
}> & (Readonly<{
  binCount: number;
  thresholds?: never;
}> | Readonly<{
  thresholds: ReadonlyArray<number>;
  binCount?: never;
}>);
type HistogramBin<T> = Readonly<{
  key: string;
  x0: number;
  x1: number;
  count: number;
  values: ReadonlyArray<T>;
  x: number;
  y: number;
  width: number;
  height: number;
}>;
type HistogramGeometry<T> = Readonly<{
  layout: CartesianLayout;
  bins: ReadonlyArray<HistogramBin<T>>;
  xTicks: ReadonlyArray<AxisTick>;
  yTicks: ReadonlyArray<AxisTick>;
}>;
declare function histogramGeometry<T>(data: ReadonlyArray<T>, value: (datum: T) => number, config: HistogramConfig): HistogramGeometry<T>;
//#endregion
export { LineGeometry as a, ScatterGeometry as c, scatterGeometry as d, HistogramGeometry as i, histogramGeometry as l, HistogramBin as n, LineGeometryConfig as o, HistogramConfig as r, ProjectedDatum as s, DatumAccessors as t, lineGeometry as u };