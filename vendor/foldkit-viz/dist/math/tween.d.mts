//#region src/math/tween.d.ts
/**
 * TEA-compatible tween primitive.
 *
 * A Tween tracks animation progress (0→1) over a given duration.
 * Drive it by dispatching a `Tick({ deltaTime })` message on each
 * animation frame and calling `tweenStep` in the update function.
 *
 * Wire the tick via foldkit's `Subscription.animationFrameEntry`:
 * ```typescript
 * Subscription.animationFrameEntry({
 *   isActive: (model) => !allTweensDone(model.tweens),
 *   toMessage: (dt) => Ticked({ dt }),
 * })
 * ```
 */
type EaseFn = (t: number) => number;
/** Linear — no easing */
declare const easeLinear: EaseFn;
/** Ease out cubic — decelerates toward the end */
declare const easeOutCubic: EaseFn;
/** Ease in cubic — accelerates from the start */
declare const easeInCubic: EaseFn;
/** Ease in-out cubic — smooth start and end */
declare const easeInOutCubic: EaseFn;
/** Ease out elastic — overshoots slightly then settles */
declare const easeOutElastic: EaseFn;
/** Ease out back — overshoots and pulls back */
declare const easeOutBack: EaseFn;
type Tween = Readonly<{
  /** Eased progress 0..1 */progress: number; /** Total animation duration in milliseconds */
  duration: number; /** Accumulated elapsed time in milliseconds */
  elapsed: number; /** Easing function applied to raw t */
  ease: EaseFn;
}>;
/** Create a new tween at rest (progress = 0, elapsed = 0). */
declare function tweenCreate(duration: number, ease?: EaseFn): Tween;
/**
 * Advance a tween by `dt` milliseconds.
 * Returns a new Tween — never mutates.
 */
declare function tweenStep(tween: Tween, dt: number): Tween;
/** True when the tween has completed (elapsed ≥ duration). */
declare function tweenDone(tween: Tween): boolean;
/** Interpolate between two numbers using the tween's current progress. */
declare function tweenValue(from: number, to: number, tween: Tween): number;
/**
 * Interpolate between two SVG path `d=` strings character-by-character.
 * Numeric tokens are interpolated; non-numeric chars are taken from `to`.
 * Both paths must have the same command structure.
 */
declare function tweenPath(from: string, to: string, tween: Tween): string;
/** True if every tween in the array is complete. */
declare function allTweensDone(tweens: ReadonlyArray<Tween>): boolean;
//#endregion
export { EaseFn, Tween, allTweensDone, easeInCubic, easeInOutCubic, easeLinear, easeOutBack, easeOutCubic, easeOutElastic, tweenCreate, tweenDone, tweenPath, tweenStep, tweenValue };