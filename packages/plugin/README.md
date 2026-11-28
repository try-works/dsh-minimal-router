# @dsh-local-router/plugin

DSH local router: per-session auto-routing between a local engine (oMLX today)
and remote providers, with evidence pages (Models, Routing, Activity, Engine)
and a plugin-owned **engine** provider that lists and calls the engine's served
models without any provider or model configuration.

## Install

From a packed tarball:

```bash
cd packages/plugin
pnpm pack --pack-destination /tmp      # produces dsh-local-router-plugin-0.1.0.tgz
```

Add it to a DSH profile's `package.json` (replace the path with your tarball):

```json
{
  "dependencies": { "@dsh-local-router/plugin": "file:/tmp/dsh-local-router-plugin-0.1.0.tgz" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@dsh-local-router/plugin"] } }
}
```

or from a checkout: `"@dsh-local-router/plugin": "file:/absolute/path/to/packages/plugin"`.

Install the profile dependencies the same way DSH does (`pnpm install` in the
profile directory), then start DSH with that profile.

## Verify

1. Open DSH web and check the sidebar entry **Router** and the five tabs
   (Overview, Models, Routing, Activity, Engine).
2. `GET /api/router/health` returns `ok: true` and a backend kind.
3. `GET /api/router/engine-provider` returns `registered: true` and the models the
   connected engine serves.
4. In the composer model menu, **Auto routing** appears per session; enabling it
   lets the router select a local engine model.

## Configuration

- **Engine endpoint/key**: Router → Engine tab (Connection), saved through
  `POST /api/router/engine`.
- **Policy**: Router → Settings (floor tps, main model) or the `router_policy` tool.
- **Local selection provider** defaults to `engine`; a profile that pins
  `localProvider` keeps that DSH-owned provider.

## Uninstall

Remove **both** install entries from the profile `package.json`: the
`@dsh-local-router/plugin` dependency **and** its entry in
`dsh.profile.bundles` (a leftover bundle entry makes the profile fail to
resolve). Run the profile install again and restart DSH; delete the `Router`
settings state if desired.

## Optional deploy

**Not designed and not executed in this release.** There is no deploy package
and no recipe here; a deploy would require creating `packages/deploy` with an
Alchemy stack (account, stack name, credentials) as a separate decision. Do not
infer a deploy path from this README.

## Development

```bash
node scripts/build-client.mjs   # rebuild packages/plugin/client/index.js
pnpm test                        # node --test suites
pnpm typecheck
```
