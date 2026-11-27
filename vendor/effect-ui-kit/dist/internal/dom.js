export const isElement = node => node?.nodeType === 1;
export const isHTMLElement = node => {
  const ctor = node?.ownerDocument?.defaultView?.HTMLElement ?? globalThis.HTMLElement;
  return ctor !== undefined && node instanceof ctor;
};
// The element an event's target is, or the element a text node is in.
export const elementOf = target => isElement(target) ? target : target?.parentElement ?? null;
export const perDocument = make => {
  const made = new WeakMap();
  return document => {
    let value = made.get(document);
    if (value === undefined) made.set(document, value = make());
    return value;
  };
};
export const focusVisible = element => {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
};
export const activeOf = root => {
  let active = root.activeElement;
  while (active?.shadowRoot?.activeElement != null) {
    active = active.shadowRoot.activeElement;
  }
  return active;
};
export const radioGroup = element => {
  const radio = element;
  if (radio.localName !== "input" || radio.type !== "radio" || radio.name === "") return [];
  // The whole tree: a form's radios can sit outside it and name it with `form`.
  return Array.from(radio.getRootNode().querySelectorAll("input[type=\"radio\"]")).filter(other => other.name === radio.name && other.form === radio.form);
};
export const onRange = event => event.composedPath().some(target => isHTMLElement(target) && target.localName === "input" && target.type === "range");
const tabbableSelector = /*#__PURE__*/["a[href]", "area[href]", "button", "input:not([type=\"hidden\"])", "select", "textarea", "iframe", "summary", "details", "audio[controls]", "video[controls]", "[tabindex]", "[contenteditable]"].join(",");
// An unchecked radio Tab skips: one in a named group that has a checked
// radio, or that isn't the group's first.
const radioOut = element => {
  const radio = element;
  if (radio.localName !== "input" || radio.type !== "radio" || radio.name === "" || radio.checked) {
    return false;
  }
  const group = radioGroup(radio);
  return group.some(other => other.checked) || group[0] !== radio;
};
// Chromium reports layout boxes for content hidden by closed `<details>`,
// even though Tab skips that content.
const collapsed = "details:not([open]) > :not(summary:first-of-type)";
export const focusable = element => element.isConnected && element.getClientRects().length > 0 && element.closest(collapsed) === null && !element.matches(":disabled") && element.closest("[inert]") === null && element.ownerDocument.defaultView?.getComputedStyle(element).visibility !== "hidden";
// Chromium reports `tabIndex` -1 for an editing host and for a `<details>`
// without a summary, but Tab still stops on both.
const tabOrder = element => {
  if (element.hasAttribute("tabindex")) return element.tabIndex;
  const host = element.localName === "details" ? element.querySelector(":scope > summary") === null : element.isContentEditable && !(element.parentElement?.isContentEditable ?? false);
  return host ? 0 : element.tabIndex;
};
const tabbable = element => tabOrder(element) >= 0 && focusable(element) && !radioOut(element);
export const tabbablesIn = root => Array.from(root.querySelectorAll(tabbableSelector)).filter(tabbable);
// Moves focus itself, as the browser's next stop after a positive
// `tabindex` can be outside `root`.
export const trapTab = (event, root) => {
  event.preventDefault();
  const found = tabbablesIn(root);
  const items = [...found.filter(element => tabOrder(element) > 0).sort((a, b) => tabOrder(a) - tabOrder(b)), ...found.filter(element => tabOrder(element) === 0)];
  if (items.length === 0) return;
  const focused = activeOf(root.ownerDocument);
  const at = items.findIndex(element => element === focused);
  const step = event.shiftKey ? -1 : 1;
  let next;
  if (at !== -1) next = at + step;else if (focused === null || focused === root || !root.contains(focused)) {
    next = event.shiftKey ? -1 : 0;
  } else {
    // Focus is on a non-stop inside `root`, such as the list.
    const after = items.findIndex(element => (focused.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    next = after === -1 ? event.shiftKey ? -1 : 0 : event.shiftKey ? after - 1 : after;
  }
  items.at(next % items.length)?.focus({
    preventScroll: true
  });
};
export const byAttribute = (document, name, value) => document.querySelector("[" + name + "=\"" + CSS.escape(value) + "\"]");
export const focusFinal = (document, popupId, fallback, lost, keyboard) => {
  const marked = byAttribute(document, "data-final-focus", popupId);
  const back = marked ?? fallback;
  if (back !== null && (marked !== null || lost)) {
    back.focus({
      preventScroll: true,
      focusVisible: keyboard ? true : undefined
    });
  }
};
export const saved = (element, names) => {
  const values = names.map(name => element.style[name]);
  return () => names.forEach((name, i) => element.style[name] = values[i]);
};
export const override = (element, styles, priority = "") => {
  const style = element.style;
  const before = Object.keys(styles).map(name => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
  for (const [name, value] of Object.entries(styles)) {
    style.setProperty(name, value, priority);
  }
  return () => {
    for (const [name, value, priority] of before) {
      if (value === "") style.removeProperty(name);else style.setProperty(name, value, priority);
    }
  };
};
//# sourceMappingURL=dom.js.map