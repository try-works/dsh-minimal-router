import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Gate: a UI-touching run cannot reach Review or Done without a declared UI
// verification, backed by a report on disk, or a written waiver. This exists
// because a run reached Done with three tabs blank while every other gate passed.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const runsDir = join(root, "runs")

const UI_PATHS = ["packages/ui/", "packages/plugin/client/"]
const UI_TEST_WORDS = /\bscene\b|story|routerDevtools|devtools/i
// The rule starts from this date: earlier runs were closed before the gate existed and
// are not retro-fitted here, but every run started on or after it must comply.
const CUTOVER = "2026-11-29"

const docs = readdirSync(runsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(runsDir, entry.name, "run.json"))
  .filter((file) => existsSync(file))
  .map((file) => ({ file, doc: JSON.parse(readFileSync(file, "utf8")) }))

const touchesUi = (doc) => {
  const text = JSON.stringify({ requirements: doc.requirements ?? [], evidence: doc.evidence ?? [], verification: doc.verification ?? {} })
  return UI_PATHS.some((p) => text.includes(p)) || UI_TEST_WORDS.test(text)
}

for (const { file, doc } of docs) {
  if (doc.status !== "review" && doc.status !== "done") continue
  const started = typeof doc.started === "string" ? doc.started : null
  if (started === null || started < CUTOVER) continue // pre-gate runs are not retro-fitted
  if (!touchesUi(doc)) continue
  const slug = dirname(file).split("/").slice(-1)[0]
  const verification = doc.verification ?? {}
  const evidence = verification.uiEvidence ?? null
  const waiver = typeof verification.uiWaiver === "string" ? verification.uiWaiver.trim() : ""
  test("ui evidence: " + slug + " declares a UI verification or a waiver", () => {
    assert.ok(evidence !== null || waiver.length >= 20, slug + " is at " + doc.status + " with no verification.uiEvidence and no verification.uiWaiver (>= 20 chars)")
  })
  if (evidence !== null) {
    test("ui evidence: " + slug + " names a report that exists", () => {
      assert.equal(typeof evidence.report, "string", "verification.uiEvidence.report must be a path")
      assert.ok(existsSync(join(root, evidence.report)), "report not found: " + evidence.report)
      assert.equal(typeof evidence.instancePort, "number", "verification.uiEvidence.instancePort must be the fresh instance's port")
    })
  }
}
