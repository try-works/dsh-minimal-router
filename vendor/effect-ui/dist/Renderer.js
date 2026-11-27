import * as Layer from "effect/Layer";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";
import * as runtime from "./internal/runtime.js";
import * as services from "./internal/services.js";
/**
 * The `Renderer` service.
 *
 * @stability experimental
 * @category services
 * @since 0.1.0
 */
export const Renderer = services.Renderer;
/**
 * Provides a `Host` to mount on.
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export const layer = host => Layer.succeed(Renderer, {
  host
});
/**
 * Declares a ref. A vocabulary wraps this to type the node by tag.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const ref = name => refAt(name, name);
const refAt = (name, key) => ({
  name,
  key,
  at: row => refAt(name, `${key}[${row}]`)
});
const isRef = u => Predicate.hasProperty(u, "name") && typeof u.name === "string" && Predicate.hasProperty(u, "key") && typeof u.key === "string" && Predicate.hasProperty(u, "at") && typeof u.at === "function";
/**
 * The Schema of a ref in a Command's `args`: it encodes to the ref's `key`.
 *
 * **Details**
 *
 * The log shows a ref Command's args through it. Decoding a key gives a ref
 * with that key, named by the part before any `at` keys.
 *
 * **Gotchas**
 *
 * The name is read up to the first `[`, so a ref whose name contains `[`
 * decodes with a shorter name. Its `key` is still exact, and the runtime
 * resolves refs by key.
 *
 * @stability experimental
 * @category schemas
 * @since 0.1.0
 */
export const Ref = /*#__PURE__*/Schema.String.pipe(/*#__PURE__*/Schema.decodeTo(/*#__PURE__*/Schema.declare(isRef, {
  expected: "Renderer.Ref"
}), /*#__PURE__*/SchemaTransformation.transform({
  decode: key => {
    const at = key.indexOf("[");
    return refAt(at < 0 ? key : key.slice(0, at), key);
  },
  encode: ref => ref.key
})));
/**
 * The `Refs` service.
 *
 * @stability experimental
 * @category services
 * @since 0.1.0
 */
export const Refs = services.Refs;
/**
 * Mounts a component tree in `container` on the `Renderer`'s host, for the
 * life of the current Scope.
 *
 * **Details**
 *
 * Every instance gets its own child Scope. Commands, Subscriptions and
 * provided Layers run in it, and closing the Scope unmounts the tree. Every
 * child is a failure boundary: a failed child shows its `fallback` until
 * its key changes. When the root itself fails, `fallback` is shown in its place
 * and the log records the root's `Failed` and `Unmounted`.
 *
 * Mounting requires the root vocabulary's host marker, so mounting a root on
 * the wrong host is a type error. Nested components are checked when they
 * mount, and a mismatch fails that child.
 *
 * `props` is the root's props or an Effect of them, such as
 * `Router.props(AppRoute)`. An Effect is run once, before `init`, and its
 * requirements are added to the mount's. `init` still only sees plain props,
 * so a Story or a test can pass them directly.
 *
 * It builds every node fresh. A server render is hydrated with
 * `HtmlHydrate.hydrate`.
 *
 * `onEmit` receives the root's events in emission order, as a parent's
 * `onEmit` would; without it nothing is retained. `init`'s events arrive
 * before `mount` returns and an update's inside `send`, both before the
 * container shows the new view, so don't read the container from the
 * callback. If the callback throws, the root fails `in` `"onEmit"` and the
 * transition's remaining events are dropped.
 *
 * The mount owns the head: on every flush that changed a view it folds the
 * placed tree's head with the root vocabulary's merge, and gives it to the
 * host's `head` once every instance has adopted. Two siblings that set one
 * single slot, such as the title, are reported to `Query.Problems` as a
 * `Head.Conflict`. With `head: false`, for a mount embedded in a page
 * something else owns, the head is computed and the Router still reads its
 * title, but the host is never given it.
 *
 * **Gotchas**
 *
 * Any Effect passed as `props` is run, so a root's props can't themselves be
 * an Effect. Props decoded from a Schema never are.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const mount = runtime.mount;
/**
 * Runs a component tree the way a server renders it, and returns the tree to
 * serialise. Server renderers such as `HtmlServer.renderToHtml` build on it.
 *
 * **Details**
 *
 * The tree renders synchronously. Provided Layers are built, and data comes
 * from queries: a per-request cache fetches each key at most once, ignores
 * `staleTime`, and dispatches each watch when its entry settles, so a watch
 * message that changes a query's args fetches the next key in the same
 * render. No Command runs: `init`'s are dropped silently, and one from
 * `update` is dropped, logged as `CommandDropped` with reason `"server"`
 * and reported as `Command.ServerCommandIssued`. Events are applied, so a
 * child can change its parent. Subscriptions other than query watches, and
 * `onMount` work, never run.
 *
 * Rendering waits until nothing is in flight or `budget` (default 500 ms) is
 * spent, whichever comes first. Any fetch in flight holds it, a prefetch
 * nobody renders included. The budget limits waiting on Layers and fetches,
 * not the render itself. A Layer that missed it, or that a `provide` kept off
 * the server with `{ server: false }`, defers its instance. A fetch that
 * missed it is interrupted and its entry isn't shipped, so the client fetches
 * it. A budget of 0 starts no fetch. The tree and the cache are serialised
 * once, in document order, and its Scopes are closed.
 *
 * `static: true` is for HTML built at deploy or held in a CDN. It is written
 * into the state, and the client hydrates every entry with an unknown age: an
 * entry is stale, and refetches once, unless its query's `staleTime` is
 * `"Infinity"`, and there is no fetch-free window.
 *
 * `elements` lists the vocabularies the server renders, by name, as a host's
 * `elements` does.
 *
 * `props` may be an Effect, as with `mount`: it is run once, before `init`,
 * and its requirements are added to the render's. The client resolves its
 * own, so with `Router.props` both sides read the route from their Router.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const prerender = (component, props, options) => runtime.prerender(component, props, {
  budget: options?.budget ?? "500 millis",
  elements: options?.elements ?? "any",
  static: options?.static
});
//# sourceMappingURL=Renderer.js.map