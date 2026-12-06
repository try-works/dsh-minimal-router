//#region src/interaction/keyboard.d.ts
/**
 * Keyboard navigation for charts, framework-free. A chart's targets (its dots,
 * bars or cells, in reading order) are stepped through with the same keys a
 * listbox or grid uses. Keys pressed with Ctrl, Alt or Meta are left to the
 * browser, so its own shortcuts keep working.
 */
type ChartCommand = Readonly<{
  _tag: 'Step';
  by: number;
}> | Readonly<{
  _tag: 'Jump';
  to: 'first' | 'last';
}> | Readonly<{
  _tag: 'Clear';
}> | Readonly<{
  _tag: 'Select';
}>;
/** The modifier keys held with a key, as FoldKit's keyboard handlers receive them. */
type ChartKeyModifiers = Readonly<{
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}>;
type ChartKeyOptions = Readonly<{
  /** How many targets Page Up and Page Down move. Default 10. */page?: number;
}>;
/**
 * The command a key gives a chart: arrows step by one, Page Up and Page Down
 * by a page, Home and End jump to the ends, Escape clears, and Enter or Space
 * selects. Undefined for any other key, or when Ctrl, Alt or Meta is held.
 */
declare function chartCommandOf(key: string, modifiers?: ChartKeyModifiers, options?: ChartKeyOptions): ChartCommand | undefined;
type TargetOptions = Readonly<{
  /** Step past either end round to the other. Default true for single steps, as charts did. */wrap?: boolean;
}>;
/**
 * The target a command leads to among `count` targets, from `current` (none
 * when nothing is active). Stepping from none starts at the first target going
 * forward and the last going back. A single step wraps unless `wrap` is false;
 * a page step stops at the ends. Clear gives none, and Select keeps the current
 * target.
 */
declare function targetAfter(count: number, current: number | undefined, command: ChartCommand, options?: TargetOptions): number | undefined;
//#endregion
export { ChartCommand, ChartKeyModifiers, ChartKeyOptions, TargetOptions, chartCommandOf, targetAfter };