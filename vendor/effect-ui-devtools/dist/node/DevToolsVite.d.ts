import type * as DevTools from "../DevTools.ts";
import * as DevToolsServer from "./DevToolsServer.ts";
/**
 * Options for the DevTools overlay mounted by `plugin`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface OverlayOptions {
    readonly position?: DevTools.Position | undefined;
    readonly exclude?: ReadonlyArray<string> | undefined;
    readonly webMcp?: boolean | DevTools.WebMcpOptions | undefined;
}
/**
 * Options for `plugin`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Options extends DevToolsServer.Options {
    /**
     * Updates edited components in place and preserves compatible component
     * Models and query results across Vite full reloads during development.
     * `true` by default; pass `false` to disable.
     */
    readonly hot?: boolean | undefined;
    /**
     * Mounts the DevTools inspector overlay automatically in development without
     * needing `DevTools.layer()` in the entry module. `true` by default; pass
     * `false` to disable, or pass `OverlayOptions`.
     */
    readonly overlay?: boolean | OverlayOptions | undefined;
}
/**
 * The parts of a Vite plugin that `plugin` returns, typed without
 * importing `vite`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Plugin {
    readonly name: string;
    readonly apply: (config: unknown, env: {
        readonly command: string;
        readonly isPreview?: boolean;
    }) => boolean;
    readonly config: (config: ViteConfig) => ViteConfig | undefined;
    readonly configResolved: (config: ViteConfig) => void;
    readonly resolveId: (id: string) => string | undefined;
    readonly load: (id: string) => string | undefined;
    readonly transform: (this: TransformContext, code: string, id: string, options?: {
        readonly ssr?: boolean | undefined;
    }) => {
        readonly code: string;
        readonly map: null;
    } | undefined;
    readonly configureServer: (server: DevServer) => void;
    readonly transformIndexHtml: () => Promise<ReadonlyArray<HtmlTag>>;
}
/**
 * The part of Vite's config that `plugin` reads and sets.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface ViteConfig {
    readonly experimental?: {
        readonly hmrPartialAccept?: boolean | undefined;
    } | undefined;
}
/**
 * The part of a Vite plugin's `transform` context that `plugin` uses.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface TransformContext {
    readonly parse: (code: string) => unknown;
}
/**
 * The parts of Vite's dev server that `plugin` uses.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface DevServer {
    readonly config: {
        readonly logger: {
            readonly info: (message: string) => void;
            readonly warn: (message: string) => void;
        };
    };
    readonly httpServer: {
        readonly once: (event: "close", listener: () => void) => unknown;
    } | null;
}
/**
 * A tag `transformIndexHtml` adds to the page.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface HtmlTag {
    readonly tag: string;
    readonly attrs: Readonly<Record<string, string>>;
    readonly injectTo: "head" | "head-prepend";
}
/**
 * Starts the DevTools server when `vite dev` starts, stops it with the
 * dev server, mounts the DevTools overlay by default, and turns on hot state
 * preservation across Vite reloads.
 *
 * **Details**
 *
 * The plugin applies to `vite dev` only, not to builds, previews or Vitest.
 * It adds a `<meta>` tag with the server's URL and `size` to each HTML page
 * Vite serves, and `DevTools` reads it so the page sends its frames there and
 * takes the server's requests. When the port is taken the plugin warns, adds
 * no `<meta>` tag, and `vite dev` runs on without the server, so a page never
 * connects to a server another project started.
 *
 * Unless `overlay: false` is passed, the plugin injects a small client module
 * that attaches the DevTools inspector overlay automatically for roots mounted
 * with `BrowserHost.mount` or `HtmlHydrate.hydrate`. If the app also provides
 * `DevTools.layer()` explicitly, that layer takes over so only one overlay
 * mounts.
 *
 * Unless `hot: false` is passed, the plugin also injects a small client
 * module that listens for Vite's `vite:beforeFullReload` event so mounted
 * `@effect/ui` roots save each instance's encoded Model and query results to
 * `sessionStorage` and adopt them after the reload. Instances whose saved
 * state no longer decodes restart from `init` with a console warning.
 *
 * It also turns on Vite's `experimental.hmrPartialAccept`, unless the config
 * sets it to `false`, and adds HMR handlers for detected component exports.
 * Compatible edits redraw mounted instances without remounting, preserving
 * their Models and running subscriptions. Other edits use the reload above,
 * including edits whose new Schemas reject the current Model or props, edits
 * that replace a child, and components with queries, shared state, parts,
 * slots or a Layer.
 * Importers that use non-component exports can also trigger a reload.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export declare const plugin: (options?: Options) => Plugin;
//# sourceMappingURL=DevToolsVite.d.ts.map