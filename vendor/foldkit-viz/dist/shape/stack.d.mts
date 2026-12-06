//#region src/shape/stack.d.ts
type StackData = Readonly<Record<string, number>>;
/** One [y0, y1] band for a single data point in a single series. */
interface StackBand {
  readonly y0: number;
  readonly y1: number;
  readonly data: StackData;
}
/** All bands for one key across the full dataset. */
interface StackSeries {
  readonly key: string;
  /** Position in the render order after ordering + offsetting. */
  readonly index: number;
  readonly bands: ReadonlyArray<StackBand>;
}
type StackOffset = 'none' | 'expand' | 'silhouette' | 'wiggle';
type StackOrder = 'none' | 'ascending' | 'descending' | 'insideOut';
interface StackConfig {
  readonly keys: ReadonlyArray<string>;
  /** Accessor for the numeric value of a key in a data row (default: `d[key] ?? 0`). */
  readonly value?: (d: StackData, key: string) => number;
  /** How to sort series before offsetting (default: 'none'). */
  readonly order?: StackOrder;
  /** How to compute baselines (default: 'none' = zero-baseline stacking). */
  readonly offset?: StackOffset;
}
declare function stack(data: ReadonlyArray<StackData>, config: StackConfig): ReadonlyArray<StackSeries>;
//#endregion
export { StackBand, StackConfig, StackData, StackOffset, StackOrder, StackSeries, stack };