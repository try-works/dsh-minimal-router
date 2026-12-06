//#region src/interaction/inspection.d.ts
type XInspectionAccessors<T> = Readonly<{
  key: (datum: T, index: number) => string;
  x: (datum: T, index: number) => number;
}>;
/** Return an original observation; equal distances choose the lexicographically smaller key. */
declare function nearestByX<T>(data: ReadonlyArray<T>, accessors: XInspectionAccessors<T>, x: number): T | null;
//#endregion
export { XInspectionAccessors, nearestByX };