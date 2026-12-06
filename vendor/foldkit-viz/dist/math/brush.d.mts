//#region src/math/brush.d.ts
/**
 * TEA-compatible brush primitive — range selection over a continuous axis.
 * Modelled after D3's brush but as pure state + messages with no DOM dependency.
 *
 * Usage pattern:
 *   1. Add `brush: BrushState` to your chart's Model
 *   2. Add brush messages to your Message union
 *   3. In update(), delegate to `brushUpdate(model.brush, msg)`
 *   4. In view(), render the brush overlay + wire pointer events
 *   5. Use `brushExtent(model.brush)` to filter/highlight data
 */
type BrushState = Readonly<{
  /** Pixel coordinate where drag started (in plot-area space) */anchor: number; /** Pixel coordinate of current drag position */
  extent: number; /** True while the user is actively dragging */
  active: boolean;
}>;
declare const BRUSH_IDLE: BrushState;
type BrushMessage = {
  readonly _tag: 'StartedBrush';
  readonly x: number;
} | {
  readonly _tag: 'MovedBrush';
  readonly x: number;
} | {
  readonly _tag: 'EndedBrush';
  readonly x: number;
} | {
  readonly _tag: 'ClearedBrush';
};
declare const StartedBrush: (x: number) => BrushMessage;
declare const MovedBrush: (x: number) => BrushMessage;
declare const EndedBrush: (x: number) => BrushMessage;
declare const ClearedBrush: () => BrushMessage;
declare function brushUpdate(state: BrushState, msg: BrushMessage): BrushState;
/**
 * Returns the selected pixel range as [lo, hi] (always lo ≤ hi).
 * Returns null when the brush is idle / has zero width.
 */
declare function brushExtent(state: BrushState): readonly [number, number] | null;
/**
 * Returns true if `x` falls within the brush selection.
 * Always false when the brush is idle.
 */
declare function brushContains(state: BrushState, x: number): boolean;
/**
 * Map brush pixel extent back to domain values using an invert function.
 * Provide the `.invert()` of a `linearInvertible` scale.
 */
declare function brushDomain(state: BrushState, invert: (px: number) => number): readonly [number, number] | null;
//#endregion
export { BRUSH_IDLE, BrushMessage, BrushState, ClearedBrush, EndedBrush, MovedBrush, StartedBrush, brushContains, brushDomain, brushExtent, brushUpdate };