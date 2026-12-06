//#region src/interaction/selection.d.ts
type SelectionAxis = 'x' | 'y';
type Selection = Readonly<{
  _tag: 'None';
}> | Readonly<{
  _tag: 'Interval';
  axis: SelectionAxis;
  domain: readonly [number, number];
}> | Readonly<{
  _tag: 'Keys';
  keys: ReadonlyArray<string>;
}>;
declare const SELECTION_NONE: Selection;
declare const intervalSelection: (axis: SelectionAxis, [first, second]: readonly [number, number]) => Selection;
declare const keySelection: (keys: ReadonlyArray<string>) => Selection;
declare const clampSelection: (selection: Selection, bounds: readonly [number, number]) => Selection;
declare const selectionContainsValue: (selection: Selection, axis: SelectionAxis, value: number) => boolean;
declare const selectionContainsKey: (selection: Selection, key: string) => boolean;
//#endregion
export { SELECTION_NONE, Selection, SelectionAxis, clampSelection, intervalSelection, keySelection, selectionContainsKey, selectionContainsValue };