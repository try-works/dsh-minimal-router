/**
 * Shared form-submission rules for the host and browser Router.
 *
 * @internal
 */
/**
 * Same-window GETs cancelled by the host but left for the Router.
 *
 * @internal
 */
export const ownedUnhandled = /*#__PURE__*/new WeakSet();
/**
 * Read an attribute through the form's own-window prototype, bypassing controls
 * named `getAttribute` that shadow the method on the form.
 *
 * @internal
 */
export const attribute = (form, name) => Object.getPrototypeOf(form).getAttribute.call(form, name);
/**
 * Where an unhandled submission goes: `"dialog"` for the `dialog` method, `"get"`
 * for a same-window GET the Router can follow, and `"native"` for POST or GET
 * targeting another window. An invalid method counts as `get`, as in the
 * browser.
 *
 * @internal
 */
export const kindOf = (form, submitter) => {
  const method = (submitter?.getAttribute("formmethod") ?? attribute(form, "method") ?? "").toLowerCase();
  if (method === "dialog") return method;
  if (method === "post") return "native";
  const target = submitter?.getAttribute("formtarget") ?? attribute(form, "target");
  return target === null || target === "" || target.toLowerCase() === "_self" ? "get" : "native";
};
//# sourceMappingURL=submit.js.map