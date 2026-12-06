# Vendoring

The upstream packages this project is built on are pinned and checked into `vendor/`,
then joined to the pnpm workspace. Nothing in the build trusts a floating upstream version:
every vendored tree carries the exact artifact hash it came from.

## What is vendored

| Directory | Package | Version | License | Source |
|---|---|---|---|---|
| `vendor/effect` | `effect` | 4.1.6 | MIT | npm |
| `vendor/effect-ui` | `@effect/ui` | 0.0.0 snapshot `fb618d4` | MIT | `pkg.pr.new` (`Effect-TS/ui`) |
| `vendor/effect-ui-kit` | `@effect/ui-kit` | 0.0.0 snapshot `fb618d4` | MIT | `pkg.pr.new` (`Effect-TS/ui`) |
| `vendor/effect-ui-devtools` | `@effect/ui-devtools` | 0.0.0 snapshot `fb618d4` | MIT | `pkg.pr.new` (`Effect-TS/ui`) |
| `vendor/alchemy-domain` | `@alchemy.run/domain` | 2.0.0-beta.87 | Apache-2.0 | npm |
| `vendor/ui-sdk-core` | `@ui-sdk/core` | 0.1.0-beta.17 | Apache-2.0 | npm |
| `vendor/ui-sdk-web` | `@ui-sdk/web` | 0.1.0-beta.17 | Apache-2.0 | npm |
| `vendor/foldkit-viz` | `@opsydyn/foldkit-viz` | 3.0.0 | MIT | npm |

Effect UI is not published to npm; its snapshots come from `pkg.pr.new` pinned to
`Effect-TS/ui` commit `fb618d45fb6d68ea269952c40e8ef84fa437a056`. Bump the commit and the
hashes together when updating.

**foldkit-viz** is vendored for the Run 40 Telemetry page: the framework-agnostic
`plot` and `svg/plot` subpaths render static SVG, so the page needs no client JavaScript.
One local patch is required and documented in
[`vendor/foldkit-viz/PATCHES.md`](../vendor/foldkit-viz/PATCHES.md): the published tarball
ships a `workspace:*` devDependency that pnpm refuses outside the upstream monorepo.
Its `effect ~4.2.0` and `@opsydyn/effect-three` peers are satisfied by the root
`pnpm.peerDependencyRules` because only the pure subpaths are imported.

Licenses: full upstream texts are kept inside each vendored tree and summarised in
[`vendor/NOTICES.md`](../vendor/NOTICES.md).

## Manifest and provenance

- `vendor/VENDOR.json` — the pinning manifest: package name, version, license, source URL,
  SHA-256 of the tarball, upstream repo/commit.
- `vendor/<id>/VENDORED.json` — written by the vendor script into each tree: same metadata
  plus the fetch time. `--verify` compares it with the manifest.

The extracted trees are the published artifacts (dist **and** source, where upstream
publishes it), so they can be inspected and patched locally.

## Commands

```sh
pnpm vendor            # fetch missing/mismatched artifacts and extract (idempotent)
pnpm vendor:verify     # check every vendored tree against the manifest SHA-256
pnpm vendor -- --force # re-download and re-extract everything
pnpm vendor -- --only effect-ui,ui-sdk-web
pnpm smoke             # resolve + import the Node-side surfaces of the stack
```

The script (`scripts/vendor.mjs`) uses `tar` for extraction and Node's `fetch` for
downloads; downloaded tarballs are cached in `.vendor-cache/` (gitignored).

## How the workspace consumes it

`pnpm-workspace.yaml` includes `vendor/*` as workspace packages, so consumers depend on
them with the workspace protocol:

```json
{
  "dependencies": {
    "effect": "workspace:*",
    "@effect/ui": "workspace:*",
    "@alchemy.run/domain": "workspace:*"
  }
}
```

`pnpm install` then links `node_modules/<name>` straight into `vendor/<id>` — editing a
vendored file is editing the dependency. `scripts/smoke.mjs` asserts the links resolve and
the runtime surfaces import (the UI SDK is browser-only and is checked structurally).

## Caveats

- **Not everything is vendored.** The four requested upstreams are; their transitive
  dependencies and peers are resolved from the registry and pinned by `pnpm-lock.yaml`.
  `@alchemy.run/domain` requires the `alchemy` package as a peer, so `alchemy@2.0.0-beta.87`
  is currently installed from npm, which drags in its Cloudflare/Rivet provider toolchain
  (~1 GB in `node_modules`, including ignored build scripts `esbuild`, `workerd`,
  `cbor-extract`). If that becomes a problem, vendor `alchemy` too, or isolate it in the
  deploy package.
- **Two Effect versions exist in the lockfile.** `alchemy` currently resolves
  `effect@4.1.5` internally while the workspace uses the vendored `effect@4.1.6`. The router
  code imports the vendored one; keep Effect values from crossing the alchemy boundary until
  this is deduped.
- **Patching vendored code.** `vendor/<id>` is ordinary tracked source, so local edits work
  immediately. Prefer recording edits as patch files under `patches/` and reapplying them in
  `scripts/vendor.mjs`, so `--force` stays reproducible; patch support is not implemented yet.
- **Committing.** The vendored trees are tracked by design (~100 MB). If the repo grows
  further, move vendor updates to a dedicated commit history or a pinned artifact store.
