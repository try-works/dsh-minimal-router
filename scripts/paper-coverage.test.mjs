import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Gate: a run page must declare every board text node it covers, so an unfilled page
// (template placeholders, no map) cannot reach Review with paper-sync green.
// Erik caught exactly this twice; the coverage file is the structural fix.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const runsDir = join(root, "runs")
const CUTOVER = "2026-11-30"

const runs = readdirSync(runsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ slug: entry.name, dir: join(runsDir, entry.name) }))
  .filter((entry) => existsSync(join(entry.dir, "run.json")))

for (const { slug, dir } of runs) {
  const doc = JSON.parse(readFileSync(join(dir, "run.json"), "utf8"))
  if (doc.status !== "review" && doc.status !== "done") continue
  const started = typeof doc.started === "string" ? doc.started : null
  if (started === null || started < CUTOVER) continue
  test("paper coverage: " + slug + " declares its board text nodes", () => {
    const coveragePath = join(dir, "paper-coverage.json")
    assert.ok(existsSync(coveragePath), slug + " is at " + doc.status + " with no paper-coverage.json: the run page is not declared, so placeholders cannot be detected")
    const coverage = JSON.parse(readFileSync(coveragePath, "utf8"))
    assert.ok(Array.isArray(coverage.nodes) && coverage.nodes.length > 20, slug + " coverage lists " + (coverage.nodes ?? []).length + " nodes; a full RT1 board has hundreds of text nodes")
    const map = JSON.parse(readFileSync(join(dir, "paper-map.json"), "utf8"))
    const mapped = new Set(map.nodes.map((n) => n.node))
    for (const node of mapped) {
      assert.ok(coverage.nodes.some((n) => n.node === node), slug + " maps " + node + " which is not in its coverage")
    }
  })
}
