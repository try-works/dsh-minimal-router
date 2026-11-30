import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { isPlaceholder } from "./paper-sync.mjs"

// Gate: a run at Review must have a Paper page that is a RECORD, not a checklist.
// Three checks, all offline:
//   1. a coverage inventory of every board text node exists (paper-coverage.json);
//   2. every live node is mapped or a waived static label, and no value node still
//      holds template boilerplate;
//   3. each stage card carries at least one token that also appears in run.json
//      (requirement/decision/follow-up id, commit sha or test file name) - i.e. the
//      card is traceable to the record rather than composed prose from nowhere.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const runsDir = join(root, "runs")
const CUTOVER = "2026-11-29"
const STAGES = ["S1", "S2A", "S3", "S4", "S5", "S6", "S7"]

const idPattern = /\b(?:R|DEC|F)-[0-9A-Z]{2,4}-[0-9]{2}\b/g
const commitPattern = /\b[0-9a-f]{7,40}\b/g
const testPattern = /[\w./-]+\.test\.(?:ts|js|mjs)/g

const tokensOf = (doc) => {
  const text = JSON.stringify(doc)
  const tokens = new Set()
  for (const re of [idPattern, commitPattern, testPattern]) {
    for (const match of text.match(re) ?? []) tokens.add(match)
  }
  return tokens
}

const runs = readdirSync(runsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ slug: entry.name, dir: join(runsDir, entry.name) }))
  .filter((entry) => existsSync(join(entry.dir, "run.json")))

for (const { slug, dir } of runs) {
  const doc = JSON.parse(readFileSync(join(dir, "run.json"), "utf8"))
  if (doc.status !== "review") continue
  const started = typeof doc.started === "string" ? doc.started : null
  if (started === null || started < CUTOVER) continue
  if (!existsSync(join(dir, "paper-map.json"))) continue

  const coveragePath = join(dir, "paper-coverage.json")
  const contentPath = join(dir, "paper-content.json")

  test("content gate: " + slug + " declares its board and every stage card is traceable", () => {
    assert.ok(existsSync(coveragePath), slug + " is at Review with no paper-coverage.json - its page is checklist-verified only")
    assert.ok(existsSync(contentPath), slug + " is at Review with no paper-content.json - no declaration of stage-card content")
    const coverage = JSON.parse(readFileSync(coveragePath, "utf8"))
    const content = JSON.parse(readFileSync(contentPath, "utf8"))
    assert.ok((coverage.nodes ?? []).length >= 100, slug + " coverage lists only " + (coverage.nodes ?? []).length + " board nodes")
    const waived = new Set((coverage.waived ?? []).map((entry) => entry.node))
    const map = JSON.parse(readFileSync(join(dir, "paper-map.json"), "utf8"))
    const mapped = new Set((map.nodes ?? []).map((entry) => entry.node))
    for (const entry of coverage.nodes ?? []) {
      if (mapped.has(entry.node) || waived.has(entry.node)) continue
      assert.ok(!isPlaceholder(entry.text ?? ""), slug + " board node " + entry.node + " still holds template boilerplate")
    }
    const tokens = tokensOf(doc)
    const present = new Set()
    for (const stage of content.stages ?? []) {
      for (const node of stage.nodes ?? []) {
        for (const match of String(node.text ?? "").match(idPattern) ?? []) if (tokens.has(match)) present.add(stage.stage)
        for (const match of String(node.text ?? "").match(commitPattern) ?? []) if (tokens.has(match)) present.add(stage.stage)
        for (const match of String(node.text ?? "").match(testPattern) ?? []) if (tokens.has(match)) present.add(stage.stage)
      }
    }
    const missing = STAGES.filter((stage) => !present.has(stage))
    assert.deepEqual(missing, [], slug + " stage cards not traceable to run.json: " + missing.join(", "))
  })
}
