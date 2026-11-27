import type * as HttpServerError from "effect/http/HttpServerError";
import * as Layer from "effect/Layer";
/**
 * The port the server listens on unless told otherwise. It's fixed, so a
 * project can commit the MCP entry that points at it.
 *
 * @stability experimental
 * @category constants
 * @since 0.1.0
 */
export declare const defaultPort = 4774;
/**
 * Options for `layer`.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Options {
    /** The port, `defaultPort` by default. */
    readonly port?: number | undefined;
    /**
     * The entries kept per session, 1,000 by default. Give pages the same
     * `size` in `DevTools.layer`, or `show_entry` lists entries a page can no
     * longer paint.
     */
    readonly size?: number | undefined;
    /**
     * Whether the `dispatch` tool may send messages. Off by default: dispatch
     * runs `update` and the real Commands it returns.
     */
    readonly dispatch?: boolean | undefined;
    /** How many closed sessions are kept, 5 by default. */
    readonly keep?: number | undefined;
}
/**
 * Serves the page, `/mcp`, `/log`, `/control` and `/watch` on `127.0.0.1`
 * at `port`.
 *
 * **Details**
 *
 * It listens on loopback only, and has no option to listen elsewhere.
 * `/mcp` rejects requests that carry an `Origin` header, and the WebSocket
 * routes accept only loopback origins, so a web page cannot reach the tools
 * or pose as an app. There is no token: any local user can connect, as they
 * can to a Vite dev server.
 *
 * A session is one mounted root, so a reload starts a new one. Tools that
 * take a `session` default to the newest connected one. A session can be
 * controlled while the tab that mounted it is open.
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export declare const layer: (options?: Options) => Layer.Layer<never, HttpServerError.ServeError>;
/**
 * The URL a page and an MCP client use for a server started with these
 * options, and the server's own page. Add `/mcp` for the MCP endpoint.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export declare const url: (options?: Pick<Options, "port">) => string;
//# sourceMappingURL=DevToolsServer.d.ts.map