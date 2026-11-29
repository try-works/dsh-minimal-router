import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { compare, coverageProblems, isPlaceholder } from "./paper-sync.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const runsDir = join(root, "runs")

/** Runs that carry a Paper map: their Paper snapshot must equal run.json. */
const mappedRuns = readdirSync(runsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(runsDir, entry.name))
  .filter((dir) => existsSync(join(dir, "paper-map.json")) && existsSync(join(dir, "paper-snapshot.json")))

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"))

test("at least one run carries a Paper map and snapshot", () => {
  assert.ok(mappedRuns.length > 0, "add runs/<slug>/paper-map.json and paper-snapshot.json")
})

for (const dir of mappedRuns) {
  const name = dir.split("/").pop()
  test("Paper matches run.json exactly: " + name, () => {
    const doc = readJson(join(dir, "run.json"))
    const map = readJson(join(dir, "paper-map.json"))
    const snapshot = readJson(join(dir, "paper-snapshot.json"))
    const problems = compare(doc, map, snapshot)
    assert.deepEqual(
      problems,
      [],
      "re-sync Paper with node scripts/paper-sync.mjs print and update the snapshot; never edit the json to match Paper"
    )
  })
}

test("coverage: a stage with no mapped row is a gate failure", () => {
  const doc = { stages: { S1: {}, S3: {} } }
  const map = { nodes: [{ node: "A", kind: "stage", stage: "S1", label: "Requirements" }] }
  const problems = coverageProblems(doc, map, { A: "✓ S1 Requirements" })
  assert.ok(problems.some((p) => p.node === "S3" && p.kind === "stage-unmapped"))
})

test("coverage: a fully mapped, filled page has no problems", () => {
  const doc = { stages: { S1: {}, S3: {} } }
  const map = { nodes: [
    { node: "A", kind: "stage", stage: "S1", label: "Requirements" },
    { node: "B", kind: "stage", stage: "S3", label: "Implementation" }
  ] }
  assert.deepEqual(coverageProblems(doc, map, { A: "✓ S1 Requirements", B: "☐ S3 Implementation" }), [])
})

test("coverage: a mapped node still showing template boilerplate fails", () => {
  const doc = { stages: { S1: {} } }
  const map = { nodes: [{ node: "A", kind: "text", from: "run" }] }
  const problems = coverageProblems(doc, map, { A: "—" })
  assert.ok(problems.some((p) => p.node === "A" && p.kind === "placeholder"))
})

test("coverage: a waiver without a reason is itself a finding", () => {
  const doc = { stages: { S1: {} } }
  const map = { nodes: [{ node: "A", kind: "stage", stage: "S1", label: "Requirements" }, { node: "B", kind: "text", from: "run", waived: "short" }] }
  const problems = coverageProblems(doc, map, { A: "✓ S1 Requirements", B: "x" })
  assert.ok(problems.some((p) => p.node === "B" && p.kind === "waiver-without-reason"))
})

test("coverage: placeholder detection covers the template boilerplate", () => {
  for (const value of ["—", "", "n/a", "NN — NN-slug", "T-###", "owner —", "Backlog / In progress / Review / Done"]) {
    assert.equal(isPlaceholder(value), true, value)
  }
  for (const value of ["Done", "T-025", "lead", "✓ S1 Requirements", "rev20 — APPROVE"]) {
    assert.equal(isPlaceholder(value), false, value)
  }
})
