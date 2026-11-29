import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { compare } from "./paper-sync.mjs"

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
