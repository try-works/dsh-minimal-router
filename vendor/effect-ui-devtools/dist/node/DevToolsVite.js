/**
 * A Vite plugin that runs the DevTools server beside `vite dev`, mounts the
 * DevTools inspector overlay automatically, and preserves compatible component
 * state across Vite reloads.
 *
 * **Example** (Adding the plugin)
 *
 * ```ts
 * import { DevToolsVite } from "@effect/ui-devtools/node"
 * import { defineConfig } from "vite"
 *
 * export default defineConfig({
 *   plugins: [DevToolsVite.plugin({ dispatch: true })]
 * })
 * ```
 *
 * No changes to the app's entry module are needed in development. An agent
 * connects to `http://127.0.0.1:4774/mcp` over Streamable HTTP, which in a
 * `.mcp.json` is
 * `{ "mcpServers": { "effect-ui": { "type": "http", "url": "http://127.0.0.1:4774/mcp" } } }`.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Predicate from "effect/Predicate";
import { metaName } from "../internal/control.js";
import * as DevToolsServer from "./DevToolsServer.js";
import * as hotExports from "./internal/hotExports.js";
const hotId = "/@effect-ui/hot";
const resolvedHotId = "\0effect-ui-hot";
const devToolsId = "/@effect-ui/devtools";
const resolvedDevToolsId = "\0effect-ui-devtools";
const hotClient = /*#__PURE__*/["if (import.meta.hot) {", "  const key = Symbol.for(\"@effect/ui/hot\");", "  import.meta.hot.on(\"vite:beforeFullReload\", () => {", "    globalThis[key]?.();", "  });", "}", ""].join("\n");
const devToolsClient = options => ["import { DevTools } from \"@effect/ui-devtools\";", `DevTools.attach(${JSON.stringify(options)});`, ""].join("\n");
const scriptRE = /\.[cm]?[jt]sx?$/;
const programOf = (context, code, id) => {
  if (id.startsWith("\0") || id.includes("/node_modules/") || id.includes("?") || !scriptRE.test(id) || code.includes("import.meta.hot")) return undefined;
  try {
    return context.parse(code);
  } catch {
    return undefined;
  }
};
const reasonOf = error => Predicate.hasProperty(error, "cause") && error.cause instanceof Error ? error.cause.message : String(error);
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
export const plugin = options => {
  const url = DevToolsServer.url(options);
  const size = Math.max(1, options?.size ?? 1_000);
  const hot = options?.hot !== false;
  const overlay = options?.overlay !== false;
  const overlayOptions = typeof options?.overlay === "object" ? options.overlay : {};
  const devToolsSource = overlay ? devToolsClient(overlayOptions) : undefined;
  let bound = Promise.resolve(false);
  let partial = false;
  return {
    name: "effect-ui-devtools",
    apply: (_, env) => env.command === "serve" && env.isPreview !== true && !("VITEST" in process.env),
    config: config => hot && config.experimental?.hmrPartialAccept === undefined ? {
      experimental: {
        hmrPartialAccept: true
      }
    } : undefined,
    configResolved: config => {
      partial = hot && config.experimental?.hmrPartialAccept === true;
    },
    resolveId: id => hot && id === hotId ? resolvedHotId : overlay && id === devToolsId ? resolvedDevToolsId : undefined,
    load: id => id === resolvedHotId ? hotClient : id === resolvedDevToolsId ? devToolsSource : undefined,
    transform(code, id, options) {
      if (!partial || options?.ssr === true) return undefined;
      const program = programOf(this, code, id);
      if (program === undefined) return undefined;
      const found = hotExports.find(program);
      if (found.length === 0) return undefined;
      return {
        code: code + hotExports.footer(found),
        map: null
      };
    },
    configureServer: server => {
      const {
        logger
      } = server.config;
      let settle = () => {};
      bound = new Promise(resolve => settle = resolve);
      const fiber = Layer.build(DevToolsServer.layer(options)).pipe(Effect.andThen(Effect.sync(() => {
        settle(true);
        logger.info("Effect UI DevTools: " + url);
        logger.info("Effect UI DevTools MCP server: " + url + "/mcp");
      })), Effect.andThen(Effect.never), Effect.scoped, Effect.catchCause(cause => Effect.sync(() => {
        settle(false);
        if (Cause.hasInterruptsOnly(cause)) return;
        logger.warn("Effect UI DevTools could not start on " + url + ": " + reasonOf(Cause.squash(cause)) + ". Give DevToolsVite.plugin another port.");
      })), Effect.runFork);
      server.httpServer?.once("close", () => {
        Effect.runFork(Fiber.interrupt(fiber));
      });
    },
    transformIndexHtml: async () => {
      const tags = [];
      if (await bound) {
        tags.push({
          tag: "meta",
          attrs: {
            name: metaName,
            content: JSON.stringify({
              url,
              size
            })
          },
          injectTo: "head"
        });
      }
      if (overlay) {
        tags.push({
          tag: "script",
          attrs: {
            type: "module",
            src: devToolsId
          },
          injectTo: "head-prepend"
        });
      }
      if (hot) {
        tags.push({
          tag: "script",
          attrs: {
            type: "module",
            src: hotId
          },
          injectTo: "head"
        });
      }
      return tags;
    }
  };
};
//# sourceMappingURL=DevToolsVite.js.map