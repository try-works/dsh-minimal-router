import { i as CartesianLayout } from "../layout-Dxn4ZwCH.mjs";

//#region src/chart/intervalBand.d.ts
type IntervalBandAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  lower: (datum: T, index: number) => number;
  upper: (datum: T, index: number) => number;
  datumKey: (datum: T, index: number) => string;
}>;
type IntervalBandPoint<T> = Readonly<{
  datum: T;
  key: string;
  x: number;
  lowerY: number;
  upperY: number;
}>;
type IntervalBandGeometry<T> = Readonly<{
  points: ReadonlyArray<IntervalBandPoint<T>>;
  path: string | null;
}>;
/** Project one ordered interval run. Bounds are supplied; no statistics are inferred. */
declare function intervalBandGeometry<T>(data: ReadonlyArray<T>, accessors: IntervalBandAccessors<T>, layout: CartesianLayout): IntervalBandGeometry<T>;
//#endregion
export { IntervalBandAccessors, IntervalBandGeometry, IntervalBandPoint, intervalBandGeometry };