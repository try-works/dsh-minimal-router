import { C as LineMark, F as PlotSpec, G as RuleMark, O as MarkSpec, P as PlotGeometry, W as Row, m as DotMark, rt as Value } from "../types-HEoq4Hki.mjs";
import { Result, Schema } from "effect";
import * as _$effect_Types0 from "effect/Types";
import * as _$effect_Cause0 from "effect/Cause";

//#region src/effect/plot.d.ts
type WireData = ReadonlyArray<Row> | Readonly<{
  length: number;
  columns: Readonly<Record<string, ReadonlyArray<Value>>>;
}>;
type WireMark<M extends MarkSpec> = M extends MarkSpec ? Omit<M, 'data'> & Readonly<{
  data?: WireData;
}> : never;
/** The portable form of PlotSpec. Numeric buffers belong to the in-memory spec. */
type WirePlotSpec = Omit<PlotSpec, 'data' | 'marks'> & Readonly<{
  data?: WireData;
  marks: ReadonlyArray<WireMark<MarkSpec>>;
}>;
declare const PlotIssue_base: new <A extends Record<string, any> = {}>(args: _$effect_Types0.VoidIfEmpty<{ readonly [P in keyof A as P extends "_tag" ? never : P]: A[P] }>) => _$effect_Cause0.YieldableError & {
  readonly _tag: "PlotIssue";
} & Readonly<A>;
declare class PlotIssue extends PlotIssue_base<{
  readonly code: 'InvalidSpec' | 'InvalidPlot' | 'MissingField';
  readonly path: string | null;
  readonly message: string;
  readonly field?: string;
}> {}
declare const PlotSpecSchema: Schema.Codec<WirePlotSpec, WirePlotSpec, never, never>;
/** Decode an unknown JSON value before checking it against the plot data. */
declare const decodePlot: (input: unknown) => Result.Result<WirePlotSpec, PlotIssue>;
/** Compile trusted or decoded input. Unexpected exceptions propagate as defects. */
declare const compileChecked: (spec: PlotSpec) => Result.Result<PlotGeometry, PlotIssue>;
type Field<T> = Extract<keyof T, string>;
type Channel<T> = Field<T> | Readonly<{
  value: Value;
}>;
type DotOptions<T> = Omit<DotMark, 'mark' | 'x' | 'y' | 'r' | 'fill' | 'stroke' | 'title' | 'symbol' | 'key'> & Readonly<{
  x: Channel<T>;
  y: Channel<T>;
  r?: Channel<T>;
  fill?: Channel<T>;
  stroke?: Channel<T>;
  title?: Channel<T>;
  symbol?: Channel<T>;
  key?: Field<T>;
}>;
type LineOptions<T> = Omit<LineMark, 'mark' | 'x' | 'y' | 'stroke' | 'title' | 'z' | 'key'> & Readonly<{
  x: Channel<T>;
  y: Channel<T>;
  stroke?: Channel<T>;
  title?: Channel<T>;
  z?: Field<T>;
  key?: Field<T>;
}>;
/** Constructors for reusable marks whose field names come from a domain row. */
declare const marksFor: <T>() => {
  dot: (options: DotOptions<T>) => DotMark;
  line: (options: LineOptions<T>) => LineMark;
  ruleY: (value: Value) => RuleMark;
};
/** Add marks in drawing order, retaining the plot's data, scales and dimensions. */
declare const addMarks: (...marks: ReadonlyArray<MarkSpec>) => (spec: PlotSpec) => PlotSpec;
//#endregion
export { PlotIssue, PlotSpecSchema, WirePlotSpec, addMarks, compileChecked, decodePlot, marksFor };