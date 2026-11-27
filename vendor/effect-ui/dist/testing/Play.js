import * as internal from "../internal/play.js";
/**
 * Mounts `component` on `TestHost` with `props`, settles, and returns a
 * cursor over it, for the life of the current Scope.
 *
 * **Details**
 *
 * `props` may be an Effect, such as `Router.props(AppRoute)` under
 * `Router.memory`, as with `TestHost.mount`. The Layers come from the
 * test's environment, `TestHost.layer()` included.
 *
 * When the scope closes with a success, the end check settles once more, so
 * a crash or a query problem after the last step still fails the test, and
 * fails on an ignored interaction nothing acknowledged. Work still asleep on
 * the clock or waiting outside the app doesn't fail it: read
 * `play.root.pending()` to assert on that. When the scope closes with a
 * failure the end check doesn't run.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const make = (component, props) => internal.begin(internal.PlayCursor, "Play", make, component, props);
//# sourceMappingURL=Play.js.map