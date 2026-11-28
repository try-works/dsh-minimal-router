# Effect UI DevTools — agent-driven verification

The Router client can publish its Effect UI message log to
[`@effect/ui-devtools`](../vendor/effect-ui-devtools), which exposes an overlay,
time travel and an MCP server an agent can read and drive. It is **opt-in**:
pages log nothing to it until you ask.

## Start the server

```bash
node node_modules/@effect/ui-devtools/dist/node/internal/bin.js --port 4774 --dispatch
# Effect UI DevTools: http://127.0.0.1:4774
# Effect UI DevTools MCP server: http://127.0.0.1:4774/mcp
```

`--dispatch` is what allows an agent to send messages; without it the server is
read-only. Open `http://127.0.0.1:4774` in a browser for the same inspector as a
page. The server is loopback-only and unauthenticated: treat it as developer
tooling, and stop it when you are done.

DSH registers it as an MCP server named `effect-ui-devtools` (see
`~/.dsh/profiles/desktop/cordis.patch.yml`, transport `streamable-http`).
**Start the server first, then the harness**: DSH does not reconnect on its own,
so a server started afterwards shows up as `server is disconnected` and the tools
are absent — restart DSH (or the devtools server) to pick it up. Until then, drive
it over HTTP with `scripts/devtools-mcp-call.mjs`, which needs no registration.

## Turn it on in the app

```js
localStorage.routerDevtools = "1"   // then reload
```

The flag is per browser because the DSH shell rewrites its URL. `?devtools=1` on
a direct page load works too, and `globalThis.__ROUTER_DEVTOOLS__ = true` for
tests. To turn it off: `localStorage.removeItem("routerDevtools")` and reload.

## Drive it as an agent

```bash
node scripts/devtools-mcp-call.mjs list_sessions
node scripts/devtools-mcp-call.mjs list_instances '{"session":"<id>"}'
node scripts/devtools-mcp-call.mjs get_state      '{"session":"<id>","instance":0}'
node scripts/devtools-mcp-call.mjs dispatch       '{"session":"<id>","instance":0,"messages":[{"_tag":"CommittedScope","scope":"localOnly"}]}'
node scripts/devtools-mcp-call.mjs diff_state     '{"session":"<id>","instance":0,"seq":3}'
```

The loop is `get_state` → `dispatch` → `wait` → `diff_state`. A dispatch runs
`update` **and the component's real Commands**, so a policy change really hits
`POST /api/router/policy` on the instance you are driving. Isolate by running a
separate `dsh` on its own port; note that the policy is an in-memory `Ref`, so
`DSH_ROUTER_DATA_DIR` does not isolate it.

Probes that isolate each layer (no browser needed):

```bash
node --experimental-strip-types scripts/devtools-log-probe.mjs        # mount → provided log
node --experimental-strip-types scripts/devtools-fanout-probe.mjs     # fanout + socket sink
node --experimental-strip-types scripts/devtools-overview-probe.mjs   # the real Overview + DevTools
```

## Two things that will bite you

1. **`MessageLog.socket` needs `WebSocketConstructor`.** Nothing provides it at
   app scope, and without it the sink fails with `Service not found:
   @effect/platform/Socket/WebSocketConstructor`, retries forever, and the server
   never sees an entry. `mount.ts` provides
   `Socket.layerWebSocketConstructorGlobal`.
2. **One `effect` instance per bundle.** `@effect/ui-devtools` declares `effect`
   and `@effect/ui` as peers; pnpm otherwise resolves its own `.pnpm` copies next
   to `vendor/`. Two copies mean two `Context` tag instances, so the app's
   `MessageLog` key differs from the fanout's and entries silently go nowhere.
   `pnpm-workspace.yaml` pins them with `overrides: {effect: workspace:*}` etc.

   This is enforced, not remembered: [`scripts/check-single-instance.mjs`](../scripts/check-single-instance.mjs)
   fails the build (before esbuild, and again on the emitted bundle) and fails the
   test suite when a copy resolves outside `vendor/` or a `.pnpm` copy is inlined.
   `pnpm run check:single` runs it alone and prints the remediation.
