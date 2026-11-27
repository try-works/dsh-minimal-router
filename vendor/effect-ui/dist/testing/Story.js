import * as replay from "../internal/replay.js";
import * as cursor from "../internal/steps.js";
import * as engine from "../internal/story.js";
class StepsImpl extends cursor.Cursor {
  project(state) {
    return {
      ...cursor.baseRecord(state),
      model: state.model,
      results: state.results,
      queries: state.queries
    };
  }
  send(message) {
    return this.act("send", "message", state => engine.dispatch(state, typeof message === "function" ? message(state.model) : message));
  }
  get model() {
    return this.state.model;
  }
  get results() {
    return this.state.results;
  }
  get queries() {
    return this.state.queries();
  }
}
/**
 * Starts a story: `init` with `props`, as a cursor in a scope. The test
 * calls steps on the cursor and reads the record from it.
 *
 * **Details**
 *
 * When the scope closes with a success, the end check runs: it fails on
 * anything pending, kept or exempt included, on a query with no result
 * unless `keepPending` named it, and on any event or send not acknowledged.
 * When the scope closes with a failure the end check doesn't run, so a
 * failed test reports only its own failure. `it.effect` from
 * `@effect/vitest` provides the scope, which closes at the end of the test.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const make = (component, props) => cursor.scoped(make, () => new StepsImpl("Story", cursor.initial(component, props)));
/**
 * The cursor after `init`. Its steps follow the acknowledgement rule, but
 * nothing checks what's pending or unacknowledged at the end.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const start = (component, props) => new StepsImpl("Story", cursor.initial(component, props));
/**
 * The parts of a headless component for a Model and props: the plain values
 * a consumer's closure would read.
 *
 * **Details**
 *
 * Given a Scene's record, a reader of shared state reads what the scene's
 * `shared` steps gave, or else each owner's default, as the scene's view
 * does.
 *
 * For a component that builds on another with `p.child`, the parts are the
 * ones the consumer gets. Each child it declares gives the parts of its
 * `init` Model, or, given a Scene's record, of the Model `givenChild` set.
 *
 * @stability experimental
 * @category queries
 * @since 0.1.0
 */
export const parts = (component, record) => {
  const state = cursor.stateOf.get(record);
  const model = state !== undefined ? state.model : record.model;
  return engine.rootParts(component, model, record.props, state ?? record);
};
/**
 * One instance's head entries for a Model and props, or for the Model,
 * props and queries of a story's or a scene's record: what its `head` option returns, or none without one.
 * The entries are typed by the component's vocabulary. The fold across the
 * tree is a `Play`'s.
 *
 * **Details**
 *
 * Given a component, every query result is empty: each query opens at the
 * args it returns for the Model and props, as on a first render. The props
 * may be left out when the component takes none.
 *
 * **Example** (A page's title)
 *
 * ```ts import.meta.vitest
 * import { Schema } from "effect"
 * import { Component, Head } from "@effect/ui"
 * import { Story } from "@effect/ui/testing"
 *
 * const Person = Component.define({
 *   name: "Person",
 *   model: Schema.Struct({ name: Schema.String }),
 *   message: Schema.Never
 * }).make({
 *   init: () => ({ name: "Ada" }),
 *   update: ($) => $.model,
 *   head: ({ model }) => [Head.title(model.name)],
 *   view: (h, model) => h.el("h1", model.name)
 * })
 *
 * Story.head(Person, { name: "Grace" }) // => [Head.title("Grace")]
 * ```
 *
 * @stability experimental
 * @category queries
 * @since 0.1.0
 */
export const head = (self, model, props) => {
  if (!("pending" in self)) {
    return self.head?.(model, props ?? {}, undefined) ?? [];
  }
  const state = cursor.stateOf.get(self);
  if (state === undefined) {
    throw new Error("Story.head: the record didn't come from a Story or a Scene");
  }
  return state.component.head?.(state.model, state.props, state.results) ?? [];
};
/**
 * Re-runs a logged session of one component, purely, and reports the first
 * place it doesn't reproduce.
 *
 * **Details**
 *
 * The replay starts at the oldest surviving `Mounted` or `Update` entry for
 * the path (the first one logged for a component with this name, unless
 * `path` is given), takes its Model, and re-runs every following message with
 * the props and query results it was recorded with, so every `update` sees
 * `$.queries` as it did when it ran, whichever entries the log still holds.
 * Commands are compared, never run. Models and events are compared with
 * `Schema.toEquivalence`, and Commands by their Wire encoding.
 *
 * The props and results are tracked with the Model, so the result is the state
 * the instance ended with. They start from the first entry's: a `Mounted`
 * entry's or an `Update` entry's recorded props and results. Each later
 * `PropsChanged` entry sets the props and each `QueryChanged` entry writes
 * its result, so props from the parent and loads that settled after the last
 * message are in the result too.
 *
 * A path that mounted more than once is replayed instance by instance, each
 * from its own entries, and the result is the state of the last one.
 *
 * It takes live entries or Wire frames. A Wire value sent as a placeholder,
 * such as a truncated Model, can't be decoded, and the error names the entry.
 *
 * @stability experimental
 * @category replay
 * @since 0.1.0
 */
export const fromLog = (component, entries, options) => replay.replayLog("Story.fromLog", component, entries, options);
//# sourceMappingURL=Story.js.map