// Guard: the client bundle must contain exactly one copy of the framework.
//
// @effect/ui-devtools declares `effect`, `@effect/ui` and `@effect/ui-kit` as
// peers. Without the workspace overrides pnpm resolves its own registry copies
// under node_modules/.pnpm next to vendor/, and a second copy means a second set
// of Context tags: a service provided through one is invisible to the other, so
// the DevTools MessageLog sink silently receives nothing.
//
// Two checks, because they fail differently:
//   resolution - the nested peers must resolve inside vendor/ (pnpm fix)
//   bundle     - the built file must not inline any .pnpm framework copy
import { existsSync, realpathSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

const VENDOR_DIR = { effect: "effect", "@effect/ui": "effect-ui", "@effect/ui-kit": "effect-ui-kit", "@effect/ui-devtools": "ui-devtools" }

const realpathOf = (path) => (existsSync(path) ? realpathSync(path) : undefined)

const PEERS = [
  { from: "node_modules/@effect/ui-devtools/node_modules", name: "effect" },
  { from: "node_modules/@effect/ui-devtools/node_modules", name: "@effect/ui" },
  { from: "node_modules/@effect/ui-devtools/node_modules", name: "@effect/ui-kit" },
  { from: "node_modules", name: "effect" },
  { from: "node_modules", name: "@effect/ui" }
]

/** Resolution check: every located copy must be the vendored one. */
export const checkResolution = (root = ROOT) => {
  const problems = []
  for (const { from, name } of PEERS) {
    const found = realpathOf(join(root, from, name))
    if (found === undefined) continue
    const expected = realpathOf(join(root, "vendor", VENDOR_DIR[name]))
    if (expected === undefined) continue
    if (found !== expected) problems.push({ name, from, found, expected })
  }
  return { ok: problems.length === 0, problems }
}

/** Bundle check: the built file must not inline a registry copy of a framework package. */
export const FRAMEWORK_MARKERS = [
  "/node_modules/.pnpm/effect@",
  "/node_modules/.pnpm/@effect+ui@",
  "/node_modules/.pnpm/@effect+ui-kit@",
  "/node_modules/.pnpm/@effect+ui-devtools@"
]

export const checkBundle = (text) => {
  const hits = FRAMEWORK_MARKERS.filter((marker) => text.includes(marker))
  return { ok: hits.length === 0, hits }
}

const remedy = () => [
  "Fix: keep the workspace overrides in pnpm-workspace.yaml (effect, @effect/ui,",
  "@effect/ui-kit, @effect/ui-devtools pinned to workspace:*), then reinstall and rebuild:",
  "  pnpm install --offline",
  "  node scripts/build-client.mjs",
  "Expected: node_modules/@effect/ui-devtools/node_modules/effect -> vendor/effect"
].join("\n")

const invoked = process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  const root = process.argv[2] === undefined ? ROOT : process.argv[2]
  const resolution = checkResolution(root)
  const bundlePath = join(root, "packages/plugin/client/index.js")
  const bundle = existsSync(bundlePath) ? checkBundle(readFileSync(bundlePath, "utf8")) : { ok: true, hits: [] }
  if (resolution.ok && bundle.ok) {
    console.log("single framework instance: ok")
    process.exit(0)
  }
  for (const problem of resolution.problems) {
    console.error("duplicate " + problem.name + " at " + problem.found + " (expected " + problem.expected + ")")
  }
  if (!bundle.ok) console.error("bundle inlines a registry framework copy: " + bundle.hits.join(", "))
  console.error(remedy())
  process.exit(1)
}
