import * as Effect from "effect/Effect";
import * as runtime from "../internal/runtime.js";
import * as Html from "./Html.js";
import * as server from "./internal/server.js";
/** Element operations on the server, where there are no elements to reach. */
const serverHtmlHost = {
  focus: () => {},
  blur: () => {},
  scrollIntoView: () => {},
  measure: () => ({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0
  }),
  select: () => {},
  requestSubmit: () => false,
  showPicker: () => false
};
/**
 * Renders a component tree to HTML, with the state the client adopts.
 *
 * **When to use**
 *
 * Use when the render needs services that belong to the request, such as
 * the current user, or when the server doesn't use `HttpRouter`. Provide
 * those services to the returned Effect per request.
 *
 * **Details**
 *
 * It needs the tree's requirements, as `BrowserHost.mount` does, and runs
 * in its own Scope. The root must render HTML or be host-neutral. Give a
 * `MessageLog` Layer to log the server run; its entries stay on the server.
 *
 * `budget` (default 500 ms) is one deadline for the whole render. It limits
 * waiting on provided Layers and fetches, not the render. A Layer that misses
 * it, or that `Component.provide(..., { server: false })` keeps off the
 * server, renders its feature children's `fallback`, and the client builds
 * that instance fresh. A fetch that misses it isn't shipped, and the client
 * fetches it after hydration. A defect renders the child's `fallback`, and
 * the client builds the child fresh.
 *
 * `props` may be an Effect, such as `Router.props(AppRoute)` under
 * `Router.static`, run once before `init`. Its requirements are added to the
 * render's. The client resolves its own props the same way, from its Router.
 *
 * `static: true` is for HTML built at deploy or held in a CDN, where the
 * data's age is unknown. The client then hydrates every entry stale: it is
 * invalidated at hydration, and refetched once, unless its query's
 * `staleTime` is `"Infinity"`. There is no fetch-free window. A page
 * prerendered without search params, such as `/search`, may be served for
 * `/search?q=x`, and a 404 prerendered at `/404` for any unknown path:
 * `Router.subscription` then delivers the Router's route without reporting
 * `RouteMismatch`. The default is HTML rendered per request, whose entries
 * hydrate fresh.
 *
 * **Gotchas**
 *
 * Read data is public: `state` includes every settled entry, including typed
 * Failures and entries no view renders.
 *
 * Route status is the app's: resolve the URL with `AppRoute.resolve` first,
 * answer a `notFound` route with a 404, a `redirected` one with a
 * permanent redirect, and one with `invalid` search keys with a temporary
 * one, even when it's also `redirected`. `HtmlServerHttp.layerHttp` does
 * this for an app served through `HttpRouter`.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const renderToHtml = (component, props, options) => Effect.suspend(() => {
  const writer = server.makeWriter();
  // `Renderer.prerender`, with the writer as the tree's sink.
  return runtime.prerender(component, props, {
    budget: options?.budget ?? "500 millis",
    elements: [Html.name],
    static: options?.static,
    sink: writer
  }).pipe(Effect.provideService(Html.Host, serverHtmlHost), Effect.map(rendered => {
    const head = server.htmlHead(rendered.head);
    return {
      // Written here, after the render's Scope has closed.
      html: writer.html(),
      state: rendered.state,
      model: rendered.model,
      head: server.headTags(head),
      htmlAttributes: server.attributes(server.htmlOwned(head)),
      bodyAttributes: server.attributes(server.bodyOwned(head))
    };
  }));
});
/**
 * The state as JSON that is safe inside `<script type="application/json">`:
 * `<` and the line separators are escaped, so the script can't end early.
 *
 * @stability experimental
 * @category utils
 * @since 0.1.0
 */
export const serializeState = state => JSON.stringify(state).replace(/[<\u2028\u2029]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
//# sourceMappingURL=HtmlServer.js.map