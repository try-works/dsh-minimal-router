import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { isPlaceholder } from "./paper-sync.mjs"

// Gate: a run at Review or Done must have a CONTENT-VERIFIED Paper page, not a checklist.
// That means: a coverage inventory of the board's text nodes, at least one composed
// mapping per stage card (those nodes are compared against run.json by paper-sync), and no
// live node still holding template boilerplate unless it is a waived static label.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const runsDir = join(root, "runs")
const CUTOVER = "2026-11-29"
const STAGES = ["S1", "S2", "S3", "S4", "S5", "S6", "S7"]

const runs = readdirSync(runsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ slug: entry.name, dir: join(runsDir, entry.name) }))
  .filter((entry) => existsSync(join(entry.dir, "run.json")))

for (const { slug, dir } of runs) {
  const doc = JSON.parse(readFileSync(join(dir, "run.json"), "utf8"))
  // Runs already approved before this gate existed are not retro-fitted; anything at
  // Review must prove its page is a record, not a checklist.
  if (doc.status !== "review") continue
  const started = typeof doc.started === "string" ? doc.started : null
  if (started === null || started < CUTOVER) continue
  if (!existsSync(join(dir, "paper-map.json"))) continue

  test("content gate: " + slug + " has a coverage inventory and composed stage mappings", () => {
    const coveragePath = join(dir, "paper-coverage.json")
    assert.ok(existsSync(coveragePath), slug + " is at " + doc.status + " with no paper-coverage.json - its Paper page is checklist-verified only")
    const coverage = JSON.parse(readFileSync(coveragePath, "utf8"))
    assert.ok((coverage.nodes ?? []).length >= 30, slug + " coverage lists only " + (coverage.nodes ?? []).length + " board nodes")
    const map = JSON.parse(readFileSync(join(dir, "paper-map.json"), "utf8"))
    const composed = (map.nodes ?? []).filter((entry) => entry.kind === "composed")
    assert.ok(composed.length >= STAGES.length, slug + " has " + composed.length + " composed mappings; each stage card needs at least one part that paper-sync compares against run.json")
    const waived = new Set((coverage.waived ?? []).map((entry) => entry.node))
    const mapped = new Set((map.nodes ?? []).map((entry) => entry.node))
    for (const entry of coverage.nodes ?? []) {
      if (mapped.has(entry.node) || waived.has(entry.node)) continue
      assert.ok(!isPlaceholder(entry.text ?? ""), slug + " board node " + entry.node + " still holds template boilerplate (" + JSON.stringify(entry.text) + ")")
    }
  })
}
