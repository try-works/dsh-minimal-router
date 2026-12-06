//#region src/chart/segments.d.ts
type SegmentAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  defined: (datum: T, index: number) => boolean;
  connect: (previous: T, next: T) => boolean;
}>;
/** Contiguous caller-defined runs, without sorting, mutation or gap inference. */
declare function contiguousRuns<T>(data: ReadonlyArray<T>, accessors: SegmentAccessors<T>): ReadonlyArray<ReadonlyArray<T>>;
//#endregion
export { SegmentAccessors, contiguousRuns };