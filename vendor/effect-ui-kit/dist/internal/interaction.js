import * as HtmlSubscription from "@effect/ui/html/HtmlSubscription";
import * as Schema from "effect/Schema";
export const Point = /*#__PURE__*/Schema.Struct({
  x: Schema.Number,
  y: Schema.Number
});
export const pointOf = ({
  x,
  y
}) => x === undefined || y === undefined ? null : {
  x,
  y
};
export const methodOf = pointerType => pointerType === "touch" || pointerType === "pen" ? pointerType : pointerType === "" ? "keyboard" : "mouse";
export const onEscape = message => HtmlSubscription.shortcuts([{
  key: "Escape",
  message,
  whileTyping: true,
  repeat: true
}]);
/**
 * Tracks input-method composition until `signal` aborts. Treats keyCode 229
 * and keydowns within 20 ms of compositionend as composing too, covering
 * browsers that clear isComposing before the final keydown.
 */
export const trackComposing = (document, signal) => {
  let ended = Number.NEGATIVE_INFINITY;
  document.addEventListener("compositionend", event => {
    ended = event.timeStamp;
  }, {
    capture: true,
    signal
  });
  return event => event.isComposing || event.keyCode === 229 || event.timeStamp - ended < 20;
};
export const onScrollbar = (target, event) => {
  if (!(target instanceof HTMLElement)) return false;
  const document = target.ownerDocument;
  const style = document.defaultView?.getComputedStyle(target);
  if (style === undefined) return false;
  const page = target === document.documentElement || target === document.body;
  const scrollsX = (page || /auto|scroll/.test(style.overflowX)) && target.clientWidth > 0 && target.scrollWidth > target.clientWidth;
  const scrollsY = (page || /auto|scroll/.test(style.overflowY)) && target.clientHeight > 0 && target.scrollHeight > target.clientHeight;
  const onY = scrollsY && (style.direction === "rtl" ? event.offsetX <= target.offsetWidth - target.clientWidth : event.offsetX > target.clientWidth);
  return onY || scrollsX && event.offsetY > target.clientHeight;
};
//# sourceMappingURL=interaction.js.map