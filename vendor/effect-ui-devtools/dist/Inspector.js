import * as internal from "./internal/inspector.js";
/**
 * Every difference between two Wire values, such as the Models of two
 * entries, in the order of `before`'s keys and then `after`'s new ones.
 *
 * **Details**
 *
 * Objects are compared key by key and arrays index by index, so an item
 * inserted at the front of an array reads as a change to every item after
 * it. A placeholder (see `MessageLog.isPlaceholder`) is a leaf whose value
 * isn't known, so a place where either value is one is reported as
 * `"unknown"`, even when both are the same placeholder.
 *
 * **Example** (Comparing two Models)
 *
 * ```ts
 * import { Inspector } from "@effect/ui-devtools"
 *
 * const changes = Inspector.diff(
 *   { status: "Dirty", token: { "~redacted": true } },
 *   { status: "Saving", token: { "~redacted": true } }
 * )
 *
 * console.log(changes)
 * // [
 * //   { kind: "changed", path: ["status"], before: "Dirty", after: "Saving" },
 * //   { kind: "unknown", path: ["token"], before: { "~redacted": true }, after: { "~redacted": true } }
 * // ]
 * ```
 *
 * @stability experimental
 * @category diffing
 * @since 0.1.0
 */
export const diff = internal.diff;
/**
 * Makes an inspector whose sessions each hold their last `size` shown entries
 * (1,000 by default).
 *
 * **Details**
 *
 * `exclude` lists message `_tag` values, matched across every component. An
 * `Update` whose message has one of those tags is omitted from `entries`, and
 * a run of them takes one slot per instance: each replaces the instance's
 * earlier excluded entry while no shown entry of any instance sits between
 * them. Links to a replaced entry resolve to `Outside`. The next shown entry
 * is still compared with the latest excluded state.
 *
 * `exclude` is not a way to hide sensitive data: later entries still carry
 * whatever an excluded message changed in the Model. Use `Schema.Redacted`
 * for sensitive values.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const make = options => internal.make({
  size: options?.size,
  isExcluded: internal.matchTags(new Set(options?.exclude))
});
//# sourceMappingURL=Inspector.js.map