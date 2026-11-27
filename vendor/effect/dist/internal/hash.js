/**
 * Back-edge count used to avoid caching entry-point-dependent hashes and
 * comparisons.
 *
 * @internal
 */
export let backEdges = 0;
/** @internal */
export const addBackEdge = () => {
  backEdges++;
};
/** @internal */
export const hashCache = /*#__PURE__*/new WeakMap();
//# sourceMappingURL=hash.js.map