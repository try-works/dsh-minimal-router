# Local patch — @opsydyn/foldkit-viz 3.0.0

## What and why

The published tarball ships a `devDependencies` entry that uses the pnpm workspace
protocol:

    "@opsydyn/effect-three": "workspace:*"

`workspace:*` is only meaningful inside the upstream monorepo. In any consumer workspace
pnpm refuses to install it (`ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`) because no package named
`@opsydyn/effect-three` exists there. Development dependencies are dead weight in a
vendored runtime tree, so this patch **removes the whole `devDependencies` block** and
nothing else.

- Removed keys (15): @duckdb/node-api, @opsydyn/effect-three, @opsydyn/testing, @types/node, ajv, apache-arrow, bun-types, effect, fast-check, happy-dom, ts-json-schema-generator, tsdown, …
- Runtime code is untouched: `dist/` is byte-identical to the published artifact.
- The pin still records the upstream tarball hash (`VENDORED.json`), so
  `node scripts/vendor.mjs --verify` keeps proving provenance.

## Reapplying after a re-vendor

`node scripts/vendor.mjs --force` (or any re-vendor of this id) restores the upstream
`package.json` and reintroduces the failure. Reapply this patch after such a run, or bump
the manifest entry only after upstream drops the `workspace:*` dev dependency.

## Effect peer

`peerDependencies` asks for `effect ~4.2.0` and `@opsydyn/effect-three >=0.6.4 <0.9.0`.
This repo pins `effect 4.1.6` and does not use the `effect-three` subpaths, so the root
`package.json` carries `pnpm.peerDependencyRules` allowing 4.1.6 and ignoring the missing
`@opsydyn/effect-three`. Only the framework-agnostic subpaths are imported:
`@opsydyn/foldkit-viz/plot` and `@opsydyn/foldkit-viz/svg/plot`.
