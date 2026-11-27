import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as AsyncResult from "effect/reactivity/AsyncResult";
import type * as Schema from "effect/Schema";
import * as Scope from "effect/Scope";
import type * as Component from "../Component.ts";
import * as Renderer from "../Renderer.ts";
import type * as View from "../View.ts";
import * as Html from "./Html.ts";
/**
 * Makes a browser host for `document`, plus `dispose`, which removes its
 * listeners.
 *
 * **Details**
 *
 * Most apps use `layer` or `mount`, which manage this for them. The host shows
 * the `html` vocabulary and host-neutral components. A component of another
 * vocabulary fails as a child when it mounts.
 *
 * The host keeps the document head in sync with the tree's folded head: the
 * `<title>`, and when `HtmlHead` is imported the rest of the `HtmlHead`.
 * It owns only tags marked `data-eui`, plus `<title>` and
 * `lang` / `dir` on `<html>`, and restores the shell's value once no entry
 * sets one. Static titles, `lang`, classes and `data-*` on `<html>` and
 * `<body>` belong in the root component's `head`, not in the shell: HTML
 * keeps the first copy of a duplicated attribute, so the shell's copy would
 * hide the framework's. `warn` reports a shell that conflicts with the head
 * on the first sync, and defaults to `console.warn`. The check runs in every
 * build, as `effect` has no development switch; it looks at the shell once,
 * and `warn: () => {}` silences it. Every host on one document shares one
 * baseline of the shell's values, captured by the first, so a second mount
 * doesn't take the first one's title for the shell's.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export declare const makeHost: (document: Document, options?: {
    readonly warn?: ((message: string) => void) | undefined;
}) => Renderer.Host<globalThis.Node> & {
    readonly dispose: () => void;
};
/**
 * The element operations behind `HtmlCommand.focus`, `blur`,
 * `scrollIntoView`, `measure`, `select`, `requestSubmit` and `showPicker`,
 * on DOM elements.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export declare const htmlHost: Context.Service.Shape<typeof Html.Host>;
/**
 * Provides the browser host as the `Renderer`, `Html.Host`, the document's
 * `Query.Visibility` and `Query.Connectivity`, its events as
 * `HtmlSubscription.GlobalEvents`, its window's frames as
 * `HtmlSubscription.AnimationFrames`, its window's media queries as
 * `HtmlSubscription.MediaQueries`, and an `HtmlImages.Images` and
 * `HtmlFiles.Files` over it, for the life of the Layer.
 *
 * **Details**
 *
 * `document` defaults to the global `document`. Closing the Layer removes the
 * host's listeners. The signals, `HtmlSubscription.GlobalEvents`,
 * `HtmlSubscription.AnimationFrames`, `HtmlSubscription.MediaQueries`,
 * `HtmlImages.Images` and `HtmlFiles.Files` use the document and its
 * `defaultView`, never globals.
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export declare const layer: (options?: {
    readonly document?: Document | undefined;
}) => Layer.Layer<Renderer.Renderer | Html.Host>;
/**
 * Passes when a root shows HTML or is host-neutral, and otherwise names the
 * host its vocabulary needs.
 *
 * @stability experimental
 * @category utility types
 * @since 0.1.0
 */
export type HtmlRoot<V> = [Renderer.HostOf<V>] extends [Html.Host] ? unknown : {
    readonly "BrowserHost.mount shows HTML elements. This root's vocabulary needs": Renderer.HostOf<V>;
};
/**
 * The options of `mount` and `mountEffect`, and of `HtmlHydrate.hydrate`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface MountOptions<V extends View.Elements, RF = never, Events = unknown> {
    /** Receives the root's events in emission order, as for `Renderer.mount`. */
    readonly onEmit?: ((event: Events) => void) | undefined;
    /** Shown in the root's place when the root itself fails. */
    readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>, h: View.Helper<never, {}> & View.Tags<V, never>) => View.Content<never, RF>) | undefined;
    readonly query?: Renderer.QueryOptions | undefined;
    /**
     * Whether this mount owns the document head: `true` by default. A mount
     * embedded in a page that something else owns, such as a widget, passes
     * `false`: it computes its head and never writes `document.title` or a
     * head tag.
     */
    readonly head?: boolean | undefined;
}
/**
 * A Layer that mounts a component tree into `container` for as long as the
 * Layer is built. It provides no service: launch it with `Layer.launch`, or
 * merge it into the app's Layer.
 *
 * **When to use**
 *
 * Use to run an app. Reach for `mountEffect` when the caller needs the root,
 * to send it messages.
 *
 * **Details**
 *
 * The root must render HTML (or be host-neutral): mounting a root of another
 * vocabulary is a type error. Nested components are checked when they mount,
 * and one of another vocabulary fails as a child. The tree's requirements
 * are the root's, minus `Html.Host`, which the host provides. When the root
 * itself fails, `fallback` is shown in its place.
 *
 * `props` may be an Effect, such as `Router.props(AppRoute)`. It runs once,
 * before `init`, and its requirements are added to the mount's, so a routed
 * app needs only this Layer and its Router's. A root's props therefore can't
 * themselves be an Effect.
 *
 * Commands and Subscriptions run on `HtmlScheduler`, unless the caller
 * provides a `Scheduler`, and the render flush on a microtask. A navigation
 * Command runs in the flush its `update` caused, which renders the new route.
 *
 * To adopt the HTML of `HtmlServer.renderToHtml` instead of building it, mount
 * with `HtmlHydrate.hydrate`.
 *
 * **The head.** The mount owns the document head: `<title>` follows the
 * tree's folded head, and when `HtmlHead` is imported so do the marked head
 * tags and the `<html>` and `<body>` attributes. A mount embedded in a page that another mount, or the
 * server, owns passes `head: false`: it still computes its head, and its
 * Router announces the title, but it leaves the document alone. With two
 * mounts on one document, only the one that owns the head writes it.
 *
 * **Example** (Launching an app)
 *
 * ```ts
 * import { BrowserHost, Html } from "@effect/ui/html"
 * import { Effect, Layer, Schema } from "effect"
 *
 * const App = Html.component({
 *   name: "App",
 *   model: Schema.Struct({}),
 *   message: Schema.Never
 * }).make({
 *   init: () => ({}),
 *   update: ($) => $.model,
 *   view: (h) => h.h1("Hello")
 * })
 *
 * // In the browser entry module.
 * Effect.runFork(Layer.launch(BrowserHost.mount(App, {}, document.getElementById("app")!)))
 * ```
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export declare const mount: <Name extends string, Props, Model, Msg, Events, R, V extends View.Elements, RF = never, RP = never>(component: Component.Members<Name, Props, Model, Msg, Events, R, V, any> & HtmlRoot<V>, props: Props | Effect.Effect<Props, never, RP>, container: globalThis.Element, options?: MountOptions<V, RF, Events>) => Layer.Layer<never, never, Exclude<R | RF | RP, Html.Host>>;
/**
 * Mounts a component tree into `container` for the life of the current
 * Scope, and returns its root.
 *
 * **When to use**
 *
 * Use when the caller needs the root: to read its Model or send it a message.
 * `mount` is the form that runs an app.
 *
 * **Details**
 *
 * It mounts and checks the root exactly as `mount` does.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export declare const mountEffect: <Name extends string, Props, Model, Msg, Events, R, V extends View.Elements, RF = never, RP = never>(component: Component.Members<Name, Props, Model, Msg, Events, R, V, any> & HtmlRoot<V>, props: Props | Effect.Effect<Props, never, RP>, container: globalThis.Element, options?: MountOptions<V, RF, Events>) => Effect.Effect<Renderer.Root<Model, Msg>, never, Exclude<R | RF | RP, Html.Host> | Scope.Scope>;
/**
 * An instance's state as a tool recorded it from the `MessageLog`: the
 * Model of a `Mounted` or `Update` entry, for a component with queries
 * its query results, and the props of its `Mounted` or latest
 * `PropsChanged` entry.
 *
 * **Details**
 *
 * Without `props`, the instance takes the props its parent's view passes it,
 * and the root the props it was mounted with. With them, it takes those, so
 * a child shows the props it had at that entry, even when its parent's
 * Model at that entry would pass it newer ones or its parent wasn't
 * recorded.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Recorded {
    readonly model: unknown;
    readonly queries?: Component.Results | undefined;
    readonly props?: unknown;
}
/**
 * A root mounted with `mount`, `mountEffect` or `HtmlHydrate.hydrate`, offered to `Controllables`
 * so a tool such as DevTools can show the page as it was at an earlier state,
 * and send a message to any of its instances.
 *
 * **Details**
 *
 * `instance` finds an instance of the root by the `instance` number its
 * `MessageLog` entries carry, while it is mounted. See `ControlledInstance`.
 *
 * `pause` hides the root's container and paints a frozen copy of the tree
 * next to it, in a copy of the container without its children and with the
 * HTML `inert` attribute. Each instance of the copy adopts the state that
 * `state` returns for its path, and one it returns nothing for starts from
 * `init`. See `Painted` for what it returns.
 *
 * The frozen copy runs nothing: no Command, `init`'s included, no
 * Subscription, query watch or fetch, element mount or provided Layer, and
 * loads no lazy component, so a feature slot whose service comes from a
 * provided Layer, and a lazy component that hasn't loaded, show their
 * `fallback`. It logs no entries, leaves the document head alone, isn't seen
 * by the Router and takes no events. A modal dialog in the copy is shown as
 * a manual popover, and an auto popover as a manual one, so the copy never
 * makes the rest of the page inert, a tool's own UI included, and never
 * closes the live tree's popovers.
 * An element mount with a `paint` option, such as
 * `Canvas.view`'s, calls it once to draw its node from the painted state.
 *
 * The live root keeps running while it's hidden: its Commands,
 * Subscriptions and updates go on, and it renders into its hidden
 * container. While it's paused, its modal dialogs and auto popovers are
 * closed, without a `toggle` or `close` reaching the Model, and its document
 * and window listeners don't hear the user's mouse, pointer, touch and key
 * input. So a click on the copy, which `inert` passes to the element under
 * it, doesn't reach the live tree or light-dismiss its popovers, and nothing
 * it shows blocks the rest of the page. Events that aren't the user's input,
 * and ones code dispatches, still reach it. Pausing again replaces the
 * painted copy. `resume` removes the copy, shows the container again, with
 * whatever happened meanwhile, and shows the modal dialogs and popovers its
 * Model has open. When
 * a paint fails, `pause` removes its copy and leaves the page as it was.
 *
 * **Gotchas**
 *
 * DOM state that isn't in a Model, such as what was typed into an
 * uncontrolled input, scroll positions, focus and media, isn't painted. An
 * element mount of the live root that measures reads zero while it's
 * hidden. Elements of the copy have the same ids as the live ones.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Controllable {
    /** The session the root's `MessageLog` entries carry. */
    readonly session: string;
    /** The root instance's path, `/<name>`. */
    readonly path: string;
    readonly pause: (state: (path: string) => Recorded | undefined) => Effect.Effect<Painted>;
    readonly resume: Effect.Effect<void>;
    /**
     * The instance of this root with this `instance` number (the number its
     * `MessageLog` entries carry), while it is mounted.
     */
    readonly instance: (instance: number) => ControlledInstance | undefined;
}
/**
 * An instance of a `Controllable` root, which a tool can send a message to.
 *
 * **Details**
 *
 * `dispatch` sends the message as the root's `send` does: the `Update` it
 * logs has the source `{ _tag: "Dispatch" }`. It runs in a step of its
 * own, after a pending view transition when there is one, and completes
 * with what happened once it ran. See `Dispatched`. The message isn't
 * decoded: a tool that takes it as JSON decodes it with `message` first.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface ControlledInstance {
    /** The number the instance's `MessageLog` entries carry. */
    readonly instance: number;
    readonly path: string;
    /** The component's name. */
    readonly component: string;
    /** The component's `message` Schema. */
    readonly message: Schema.Top;
    /** Sends a message to the instance as a dispatch, and tells what happened. */
    readonly dispatch: (message: unknown) => Effect.Effect<Dispatched>;
}
/**
 * What `ControlledInstance.dispatch` did.
 *
 * **Details**
 *
 * `Updated` has the seq of the `Update` entry it logged, and `Failed` the
 * seq of the `Failed` entry, when `update` threw. `Ignored` ran no
 * `update`, because the instance had closed, was waiting to adopt the
 * server's nodes or the root was frozen, or it ran one that returned
 * nothing, which is `unchanged`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Dispatched = {
    readonly _tag: "Updated";
    readonly seq: number;
} | {
    readonly _tag: "Failed";
    readonly seq: number;
} | {
    readonly _tag: "Ignored";
    readonly reason: "closed" | "waiting" | "frozen" | "unchanged";
};
/**
 * What `Controllable.pause` painted that differs from the page at that state.
 *
 * **Details**
 *
 * `fellBack` has the paths of the instances `state` returned nothing for,
 * which started from `init`. `fallbacks` has the path of each instance
 * whose view shows a feature slot's `fallback`, because the copy doesn't
 * build the provided Layer the feature's service comes from. `skipped` has
 * the path of each instance whose view puts an element mount on the copy
 * that has no `paint`, or whose `paint` threw, so its node may be blank.
 * All three may show something the page never showed at that state.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Painted {
    readonly fellBack: ReadonlyArray<string>;
    readonly fallbacks: ReadonlyArray<string>;
    readonly skipped: ReadonlyArray<string>;
}
/**
 * Where `mount`, `mountEffect` and `HtmlHydrate.hydrate` offer their roots to be paused and sent
 * messages.
 *
 * **Details**
 *
 * `register` is called with each root as it mounts, and the function it
 * returns when the root unmounts. The default ignores every root, so a tool
 * that controls roots provides its own.
 *
 * @stability experimental
 * @category services
 * @since 0.1.0
 */
export interface Controllables {
    readonly register: (root: Controllable) => () => void;
}
/**
 * The `Controllables` service, read by `mount`, `mountEffect` and
 * `HtmlHydrate.hydrate`.
 *
 * @stability experimental
 * @category services
 * @since 0.1.0
 */
export declare const Controllables: Context.Reference<Controllables>;
//# sourceMappingURL=BrowserHost.d.ts.map