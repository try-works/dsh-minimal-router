import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { BUILD_ID_FILES, computeBuildId, computeBuildIdForRoot } from "./build-id.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

test("computeBuildId is deterministic for identical bytes", () => {
  const files = BUILD_ID_FILES.map((relPath) => ({ relPath, content: "content-of-" + relPath }))
  const first = computeBuildId(files)
  const second = computeBuildId(files.map((file) => ({ ...file })))
  assert.equal(first, second)
  assert.match(first, /^[0-9a-f]{64}$/)
})

test("computeBuildId changes when any listed file changes by one byte", () => {
  const files = BUILD_ID_FILES.map((relPath) => ({ relPath, content: "content-of-" + relPath }))
  const base = computeBuildId(files)
  const changed = files.map((file, index) =>
    index === 0 ? { relPath: file.relPath, content: file.content + "x" } : file
  )
  assert.notEqual(computeBuildId(changed), base)
})

test("the canonical BUILD_ID_FILES list is exactly the 11 lib and 8 domain sources, in order, and excludes build-id.js and all test files", () => {
  assert.deepEqual(BUILD_ID_FILES, [
    "packages/plugin/lib/index.js",
    "packages/plugin/lib/host.js",
    "packages/plugin/lib/evidence.js",
    "packages/plugin/lib/routing.js",
    "packages/plugin/lib/route-application.js",
    "packages/plugin/lib/backend.js",
    "packages/plugin/lib/engine-adapter.js",
    "packages/plugin/lib/capability-sync.js",
    "packages/plugin/lib/telemetry.js",
    "packages/plugin/lib/settings-store.js",
    "packages/plugin/lib/settings-route.js",
    "packages/domain/src/policy.ts",
    "packages/domain/src/policy-rules.ts",
    "packages/domain/src/routing.ts",
    "packages/domain/src/ledger.ts",
    "packages/domain/src/evidence.ts",
    "packages/domain/src/Policy.aggregate.ts",
    "packages/domain/src/context-settings.ts",
    "packages/domain/src/roles.ts"
  ])
})

test("the committed lib/build-id.js equals recomputing over the current bytes (freshness guard)", () => {
  const artifact = join(root, "packages/plugin/lib/build-id.js")
  assert.ok(existsSync(artifact), "build-id.js artifact must be committed")
  const committed = readFileSync(artifact, "utf8")
  const match = /export const buildId = "([0-9a-f]{64})"/.exec(committed)
  assert.ok(match, "build-id.js must export buildId as a 64-hex string")
  assert.equal(match[1], computeBuildIdForRoot(root))
})