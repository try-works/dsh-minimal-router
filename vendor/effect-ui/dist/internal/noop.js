import * as Predicate from "effect/Predicate";
// The same string as `Component.NoopTypeId`, which the annotation checks. Declared here too so this module
// needs `Component.ts` for types only.
const TypeId = "~@effect/ui/Component/Noop";
/** @internal */
export const noop = /*#__PURE__*/Object.freeze({
  [TypeId]: TypeId
});
/**
 * Recognises the value by its type id, not by identity, so a copy made by another copy of `effect` in the
 * same bundle counts.
 *
 * @internal
 */
export const isNoop = u => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
//# sourceMappingURL=noop.js.map