import type * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as Component from "../Component.ts";
import type * as Renderer from "../Renderer.ts";
import type * as View from "../View.ts";
import type * as BrowserHost from "./BrowserHost.ts";
import * as Html from "./Html.ts";
/**
 * What `renderToHtml` returns.
 *
 * **Details**
 *
 * `html` is the body markup for the app's container. `state` maps each
 * instance's path to its Schema-encoded Model, plus `~deferred`, the
 * settled query entries under `~query`, the last message each owner of
 * shared state got from its reports under `~reported`, and `~static` for a
 * static render;
 * pass it to `BrowserHost.mount`. `model` is the root's Model
 * after the server run, for app code that sets the status (a 404 for a
 * missing record), or `undefined` if the root failed. `head` holds the
 * `<title>`, meta, link and JSON-LD tags, and `htmlAttributes` and
 * `bodyAttributes` the attributes for `<html ${htmlAttributes}>` and
 * `<body ${bodyAttributes}>`. All of them are escaped.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Rendered<out Model> {
    readonly html: string;
    readonly state: Renderer.State;
    readonly model: Model | undefined;
    readonly head: string;
    readonly htmlAttributes: string;
    readonly bodyAttributes: string;
}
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
export declare const renderToHtml: <Name extends string, Props, Model, Msg, Events, R, V extends View.Elements, RP = never>(component: Component.Members<Name, Props, Model, Msg, Events, R, V, any> & BrowserHost.HtmlRoot<V>, props: Props | Effect.Effect<Props, never, RP>, options?: {
    readonly budget?: Duration.Input | undefined;
    readonly static?: boolean | undefined;
}) => Effect.Effect<Rendered<Model>, never, Exclude<R | RP, Html.Host>>;
/**
 * The state as JSON that is safe inside `<script type="application/json">`:
 * `<` and the line separators are escaped, so the script can't end early.
 *
 * @stability experimental
 * @category utils
 * @since 0.1.0
 */
export declare const serializeState: (state: Renderer.State) => string;
//# sourceMappingURL=HtmlServer.d.ts.map