import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ROOT, checkBundle, checkResolution } from "./check-single-instance.mjs"

test("the framework resolves to one copy: the vendored one", () => {
  const resolution = checkResolution(ROOT)
  assert.deepEqual(
    resolution.problems,
    [],
    "duplicate framework copies: run pnpm install --offline so the peers resolve into vendor/"
  )
})

test("the committed client bundle inlines no registry framework copy", () => {
  const text = readFileSync(join(ROOT, "packages/plugin/client/index.js"), "utf8")
  const bundle = checkBundle(text)
  assert.deepEqual(bundle.hits, [], "rebuild with node scripts/build-client.mjs")
})

test("the bundle check catches a registry copy", () => {
  const poisoned = 'var x = "/node_modules/.pnpm/effect@4.1.6/node_modules/effect/dist/index.js"'
  assert.equal(checkBundle(poisoned).ok, false)
  assert.deepEqual(checkBundle(poisoned).hits, ["/node_modules/.pnpm/effect@"])
})
