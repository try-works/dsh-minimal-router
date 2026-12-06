import { i as CartesianLayout } from "../layout-Dxn4ZwCH.mjs";

//#region src/chart/errorBars.d.ts
type ErrorBarAccessors<T> = Readonly<{
  position: (datum: T, index: number) => number;
  lower: (datum: T, index: number) => number;
  upper: (datum: T, index: number) => number;
  datumKey: (datum: T, index: number) => string;
}>;
type ErrorBarSegment = Readonly<{
  start: readonly [number, number];
  end: readonly [number, number];
}>;
type ErrorBarMark<T> = Readonly<{
  datum: T;
  key: string;
  stem: ErrorBarSegment;
  lowerCap: ErrorBarSegment;
  upperCap: ErrorBarSegment;
}>;
/** Independent straight segments, as in D3 curve/linear. Bounds are supplied, not inferred. */
declare function errorBarGeometry<T>(data: ReadonlyArray<T>, accessors: ErrorBarAccessors<T>, layout: CartesianLayout, options: Readonly<{
  axis: 'x' | 'y';
  capSize: number;
}>): ReadonlyArray<ErrorBarMark<T>>;
//#endregion
export { ErrorBarAccessors, ErrorBarMark, ErrorBarSegment, errorBarGeometry };