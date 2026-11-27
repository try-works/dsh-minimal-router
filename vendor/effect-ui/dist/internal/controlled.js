/** @internal */
const wanted = /*#__PURE__*/new WeakMap();
/** @internal */
export const want = (node, name, value) => {
  if (value === undefined) {
    wanted.get(node)?.delete(name);
    return;
  }
  let values = wanted.get(node);
  if (values === undefined) wanted.set(node, values = new Map());
  values.set(name, value);
};
/** @internal */
export const wantedOf = node => wanted.get(node);
//# sourceMappingURL=controlled.js.map