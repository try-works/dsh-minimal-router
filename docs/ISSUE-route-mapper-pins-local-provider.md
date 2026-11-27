# Issue — route mapper pins a session to a local provider instead of routing remote

## Summary

The dsh-local-router plugin's route mapper only knows about **one** local provider
(`omlx`). It treats any current model selection whose provider is **not** `omlx`
as "the agent's own remote route" and re-selects it. Because `mtplx-inkling` is
also a local provider (registered via `llm-pi-ai`), a session whose model is set
to `mtplx-inkling` gets **pinned to `mtplx-inkling` on every step** — even though
the routing decision is `remote` (`mainScope: remoteOnly`). The result is a loop
of `Connection error / TRANSPORT` against a dead local endpoint, instead of routing
to the remote DeepSeek provider.

## Symptom

- A root session (title "Implementation", `session-59d9c70d-…`) failed repeatedly with
  `Failure reason: Connection error (TRANSPORT)`.
- Router ledger rows show the contradiction:
  `decision: "remote"`, but `provider: "mtplx-inkling"`, `selectedModel: "mtplx-inkling-2-mini-optimized-quality"`, `applied: true`.
- Expected: with `mainScope: remoteOnly`, a "remote" decision must resolve to the
  remote provider (deepseek-official), never to a local provider.

## Root cause

In `packages/plugin/lib/route-application.js`:

1. The only local provider is hardcoded to `"omlx"`:
   - `route-application.js:165` — `const localProvider = options.localProvider ?? "omlx"`
2. In `map()` (`route-application.js:182`), a "remote" decision with no `remoteFixed`
   falls back to the heuristic at **line 193**:
   ```js
   if (current !== null && current.provider !== localProvider) return current
   ```
   This assumes any non-`omlx` provider is remote. `mtplx-inkling` is local, so it is
   wrongly returned as the remote route and then `agent.model.select(...)` re-applies it.
3. `captureRemote()` (`route-application.js:340`) makes the same assumption at **line 348**:
   ```js
   if (current !== null && current.provider !== mapper.localProvider) {
     state.remoteSelection = current
   }
   ```
   so `mtplx-inkling` is captured as the "remote baseline".
4. `lib/index.js` sets the same default and never supplies a fixed remote mapping:
   - `index.js:37` — `config.localProvider ?? process.env.DSH_ROUTER_LOCAL_PROVIDER ?? "omlx"`
   - `index.js:58` — `remoteProvider: config.remoteProvider` (no `remoteModel`, so `remoteFixed` stays `null`)

Net effect: the router has no authoritative "remote = deepseek-official" mapping and no
notion of which providers are local beyond `omlx`, so it falls back to "whatever
non-omlx provider the session is currently on" — which includes other local providers.

## Expected behavior

- A `remote` decision resolves to the configured remote provider (deepseek-official),
  never to a local provider.
- A `local` decision resolves to a local provider and never re-selects another local provider.
- The router must not override a session's own selection unless it can map the decision to
  a correct provider/model pair.

## Fix direction

1. **Make the remote route explicit** — configure the plugin with
   `remoteProvider: "deepseek-official"` and `remoteModel` (e.g. `deepseek-v4-pro`),
   so `remoteFixed` is set and `map()` line 188 returns it before the heuristic.
2. **Make local-provider detection complete** — introduce a set of known local providers
   (`omlx`, `mtplx`, `mtplx-inkling`, `lamq`) and replace
   `current.provider !== localProvider` with `!isLocalProvider(current.provider)` in both
   `map()` (line 193) and `captureRemote()` (line 348).
3. Keep the existing intent: if the session is already on a genuinely remote provider
   (deepseek-official), preserve that selection as the remote route.

## Files involved

- `packages/plugin/lib/route-application.js` — `createRouteMapper`, `captureRemote` (the bug)
- `packages/plugin/lib/index.js` — `apply()` provider defaults / mapper construction
- `packages/plugin/cordis.patch.yml` — where `remoteProvider`/`remoteModel` config can be added
- `packages/plugin/lib/host.js` — `initialPolicy()` (`mainModel: "DeepSeek 4.1 Flash"` is a display name, not a provider/model pair)

## Acceptance criteria

- With `mainScope: remoteOnly` and a session whose current selection is `mtplx-inkling`,
  the router records `decision: "remote"` **and** `provider: "deepseek-official"` (or the
  configured remote provider) — never `mtplx-inkling`.
- `agent.model.select` is not called to re-select a local provider for a remote decision.
- A regression test is added (alongside `route-application.test.js`) asserting a non-`omlx`
  local provider is never chosen as the remote route; full suite stays green.

## Out of scope / notes

- A separate issue: deepseek-official idle-times-out on very large (~600K-token) contexts
  (`DeepSeek Messages stream idle timeout`, 300s watchdog). This is **not** this bug.
- The live profile was unblocked by removing `@dsh-local-router/plugin` from
  `~/.dsh/profiles/desktop/package.json` `dsh.profile.bundles` (backup
  `package.json.bak-2026-11-27T14-57-01-390Z`). Re-add it with the fix before re-testing live.

## Status

**Fixed** in `e6b84fc`. `DEFAULT_LOCAL_PROVIDERS` now includes `omlx`, `mtplx`,
`mtplx-inkling` and `lamq`; `map()` and `captureRemote()` use `isLocalProvider()`
instead of a single `localProvider` comparison; `cordis.patch.yml` pins
`remoteProvider: deepseek-official` / `remoteModel: deepseek-v4-pro`. Two regression
tests cover the non-omlx local-provider case; full suite 182/182. The desktop profile
has not been re-enabled (still on backup) pending a live re-test.
