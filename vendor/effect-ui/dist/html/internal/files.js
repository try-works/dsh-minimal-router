import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
/** @internal */
export const Files = /*#__PURE__*/Context.Reference("@effect/ui/html/HtmlFiles/Files", {
  defaultValue: () => pending
});
const pending = {
  pick: () => Effect.never
};
/** @internal */
export let picker;
/** @internal */
export const load = pick => {
  picker = pick;
};
//# sourceMappingURL=files.js.map