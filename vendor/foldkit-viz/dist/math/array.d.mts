//#region src/math/array.d.ts
/**
 * @module math/array
 * @description
 * Aggregation, search, and transformation utilities — D3 `d3-array` parity.
 * Works with plain `ReadonlyArray<T>` and optional accessor functions.
 * @category Array
 */
/**
 * Returns `[min, max]` in a single pass, or `[undefined, undefined]` for an empty array.
 * @category Array
 */
declare function extent<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): readonly [number, number] | readonly [undefined, undefined];
declare function sum<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): number;
declare function mean<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): number;
declare function median<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): number;
declare function variance<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): number;
declare function deviation<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): number;
declare function cumsum<T>(values: ReadonlyArray<T>, accessor?: (v: T) => number): ReadonlyArray<number>;
declare function group<T, K>(values: ReadonlyArray<T>, key: (v: T) => K): Map<K, ReadonlyArray<T>>;
declare function rollup<T, K, R>(values: ReadonlyArray<T>, reduce: (group: ReadonlyArray<T>) => R, key: (v: T) => K): Map<K, R>;
/**
 * Returns the index of the first value in `sorted` greater than `value`.
 * Equivalent to D3's `bisectRight` — the default `d3.bisect`.
 */
declare function bisect(sorted: ReadonlyArray<number>, value: number): number;
/**
 * Returns the index of the first value in `sorted` greater than or equal to `value`.
 * Equivalent to D3's `bisectLeft`.
 */
declare function bisectLeft(sorted: ReadonlyArray<number>, value: number): number;
declare function pairs<T>(values: ReadonlyArray<T>): ReadonlyArray<readonly [T, T]>;
declare function zip<A, B>(a: ReadonlyArray<A>, b: ReadonlyArray<B>): ReadonlyArray<readonly [A, B]>;
/** Generate an array of `count` evenly-spaced values from `start` to `stop` (inclusive). */
declare function range(start: number, stop: number, step?: number): ReadonlyArray<number>;
//#endregion
export { bisect, bisectLeft, cumsum, deviation, extent, group, mean, median, pairs, range, rollup, sum, variance, zip };