import { onScrollbar } from "./interaction.js";
import { inKept } from "./topLayer.js";
export const listenOutside = (document, signal, outside) => {
  let touchPress = false;
  const onPointerDown = event => {
    touchPress = false;
    const target = event.target;
    if (!outside.open() || target === null || event.button !== 0 && outside.anyButton?.() !== true || !event.isPrimary || outside.inside(target)) return;
    if (inKept(target)) return;
    if (event.pointerType === "touch") touchPress = true;else if (!onScrollbar(target, event)) outside.pressed(event.pointerType);
  };
  const onClick = event => {
    if (!touchPress) return;
    touchPress = false;
    const target = event.target;
    if (outside.open() && target !== null && !outside.inside(target)) {
      outside.pressed("touch");
    }
  };
  const focused = outside.focused;
  const onFocusIn = event => {
    const target = event.target;
    if (outside.open() && target !== null && !outside.inside(target)) {
      focused?.();
    }
  };
  document.addEventListener("pointerdown", onPointerDown, {
    capture: true,
    signal
  });
  document.addEventListener("click", onClick, {
    capture: true,
    signal
  });
  if (focused !== undefined) {
    document.addEventListener("focusin", onFocusIn, {
      capture: true,
      signal
    });
  }
};
export const releasedOutside = (event, inside, anchor) => {
  const target = event.target;
  if (target === null || inside(target)) return false;
  if (anchor === null) return true;
  const r = anchor.getBoundingClientRect();
  return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
};
//# sourceMappingURL=outside.js.map