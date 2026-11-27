/**
 * How the test tools deliver a document or window event: `HtmlScene`'s
 * `fireDocument`, `fireCustomEvent` and `fireWindow`, and
 * `TestGlobalEvents`' `fire` and `fireCustomEvent`.
 *
 * @internal
 */
import * as scene from "../../internal/scene.js";
import * as defaults from "./defaults.js";
const key = /*#__PURE__*/defaults.keyPayload("", undefined);
const pointerEvents = /*#__PURE__*/new Set(["click", "mousedown", "mouseup", "pointerup", "pointercancel"]);
/**
 * Fires `event` at the capture listeners, then at the bubble ones, and
 * returns whether one cancelled the default.
 *
 * `listening` is asked for a phase's listeners as the phase starts, as a
 * browser reads them, so a bubble listener the capture phase added hears the
 * event. Each gets `given` over a key's or a pointer's defaults, with
 * `defaultPrevented` true when given so or once an earlier listener
 * cancelled.
 *
 * @internal
 */
export const fire = (event, given, listening) => {
  const defaults = event === "keydown" || event === "keyup" ? key : pointerEvents.has(event) ? scene.pointer : undefined;
  const prevented = given?.defaultPrevented === true;
  let cancelled = false;
  const preventDefault = () => {
    cancelled = true;
  };
  for (const capture of [true, false]) {
    for (const listener of listening(capture)) {
      listener({
        ...defaults,
        ...given,
        defaultPrevented: prevented || cancelled
      }, preventDefault);
    }
  }
  return cancelled;
};
export const custom = given => ({
  ...given,
  detail: given?.detail ?? null
});
//# sourceMappingURL=fireGlobal.js.map