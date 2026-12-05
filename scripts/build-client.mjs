// Rebuild the DSH client bundle from packages/plugin/client/index.ts.
//
// Exact command (documented for the live-review fix):
//   esbuild packages/plugin/client/index.ts --bundle --format=cjs --platform=browser --target=es2022 --external:react --outfile=<tmp>
// then wrapped in window.__ModuleLoader__.load({ id, factory(require){...} }).
// esbuild is resolved from node_modules/.pnpm (esbuild@0.28.2) so no install
// step is needed after pnpm install.
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { tmpdir } from "node:os"
import { checkBundle, checkResolution } from "./check-single-instance.mjs"
import { writeBuildIdArtifact } from "./build-id.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

const findEsbuild = () => {
  const pnpmDir = join(root, "node_modules", ".pnpm")
  const candidates = readdirSync(pnpmDir).filter((name) => name.startsWith("esbuild@"))
  for (const candidate of candidates) {
    const bin = join(pnpmDir, candidate, "node_modules", "esbuild", "bin", "esbuild")
    if (existsSync(bin)) return bin
  }
  throw new Error("esbuild not found under node_modules/.pnpm — run pnpm install first")
}

const esbuild = findEsbuild()
const tmp = join(tmpdir(), "dsh-router-client.cjs")
const entry = join(root, "packages/plugin/client/index.ts")
const outfile = join(root, "packages/plugin/client/index.js")

console.log("esbuild:", esbuild)
console.log("entry:  ", entry)

// Refuse to build a bundle that would carry two copies of the framework: a
// second copy means a second set of Context tags, and services provided through
// one are invisible to the other (the DevTools log sink goes silent).
const resolution = checkResolution(root)
if (!resolution.ok) {
  for (const problem of resolution.problems) {
    console.error("duplicate " + problem.name + " at " + problem.found + " (expected " + problem.expected + ")")
  }
  console.error("Run pnpm install --offline after checking the overrides in pnpm-workspace.yaml.")
  process.exit(1)
}

// Run 30 (DEC-30-06/07): regenerate the committed lib/build-id.js from the
// canonical 15-file list and stamp the same id into the client bundle, so the
// host artifact and the client stamp stay in one run.
const buildId = writeBuildIdArtifact()
console.log("build-id:", buildId)

const result = spawnSync(
  process.execPath,
  [esbuild, entry, "--bundle", "--format=cjs", "--platform=browser", "--target=es2022", "--loader:.css=text", "--external:react",
    "--external:@deepseek-ai/dsh-client-ui-primitives", "--outfile=" + tmp, "--log-level=warning",
    "--define:__ROUTER_BUILD_ID__=\"" + buildId + "\""],
  { cwd: root, stdio: "inherit" }
)
if (result.status !== 0) process.exit(result.status ?? 1)

const body = readFileSync(tmp, "utf8")
const bundled = checkBundle(body)
if (!bundled.ok) {
  console.error("bundle inlines a registry framework copy: " + bundled.hits.join(", "))
  console.error("Run pnpm install --offline after checking the overrides in pnpm-workspace.yaml.")
  process.exit(1)
}
const wrapped =
  'window.__ModuleLoader__.load({\n' +
  '  id: "@try-works/dsh-minimal-router",\n' +
  '  factory(require) {\n' +
  '    var module = { exports: {} };\n' +
  '    var exports = module.exports;\n' +
  body +
  '    return module.exports;\n' +
  '  }\n' +
  '});\n'
writeFileSync(outfile, wrapped)
console.log("wrote:", outfile, wrapped.length, "chars,", wrapped.split("\n").length, "lines")
