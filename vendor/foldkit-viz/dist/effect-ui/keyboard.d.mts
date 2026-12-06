import { ChartCommand, ChartKeyOptions, TargetOptions } from "../interaction/keyboard.mjs";
import { Html } from "effect/ui/html";

//#region src/effect-ui/keyboard-event.d.ts
/** The fields this adapter reads from an Effect UI keydown payload. */
type ChartKeyEvent = Pick<Html.KeyPayload, 'key' | 'ctrl' | 'alt' | 'meta' | 'composing' | 'editable'>;
//#endregion
//#region src/effect-ui/keyboard.d.ts
/** An Effect UI keydown handler. Use `preventDefault: true` to consume only handled keys. */
declare const chartKeyDown: <M>(toMessage: (command: ChartCommand) => M, options?: ChartKeyOptions) => (keyEvent: ChartKeyEvent) => M | undefined;
type ChartFocusConfig<M> = Readonly<{
  /** How many targets there are, in reading order. */count: number; /** The active target, if any. */
  current: number | undefined; /** A selector for the element to focus for a target. */
  focusSelector: (target: number) => string; /** Maps the target and command to an application message. */
  toMessage: (target: number, command: ChartCommand) => M;
}> & ChartKeyOptions & TargetOptions;
/** Computes a roving-focus target and message for an application's scoped focus command. */
declare const chartKeyDownFocus: <M>(config: ChartFocusConfig<M>) => (keyEvent: ChartKeyEvent) => Readonly<{
  focusSelector: string;
  message: M;
}> | undefined;
//#endregion
export { ChartFocusConfig, type ChartKeyEvent, chartKeyDown, chartKeyDownFocus };