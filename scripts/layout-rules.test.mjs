import assert from "node:assert/strict"
import { test } from "node:test"
import { evaluateProbes, MAX_ROW_PX, MIN_REQUEST_PX, TOLERANCE_PX } from "./layout-rules.mjs"

// Red-path proof for the layout gate (Run 32, R5-B3): these fixtures are the
// states the gate exists to catch, plus the one it must NOT catch (the mobile
// layout at exactly 760, which failed a previous version of the harness).
const base = {
  activeTab: "activity",
  visibleTabs: ["activity"],
  hasRoot: true,
  expectedRoot: ".page-body",
  overflowCount: 0,
  overflowing: [],
  tableScroll: 0,
  maxRow: 45,
  requestWidth: 284
}
const probe = (overrides) => ({ width: 1440, tab: "Activity", ...base, ...overrides })

test("a clean probe produces no failure", () => {
  assert.deepEqual(evaluateProbes([probe({})]), [])
})

test("the pre-fix Activity state fails: overflow, table scroll, tall rows and a collapsed request column", () => {
  // db1fafb^ @1024: table scrollWidth 612 vs clientWidth 437, request cell 0
  const failures = evaluateProbes([
    probe({ width: 1024, overflowCount: 12, overflowing: ["router-table", "router-row"], tableScroll: 175, maxRow: 120, requestWidth: 0 })
  ])
  assert.ok(failures.some((f) => f.includes("element(s) overflow")), "overflow must fail")
  assert.ok(failures.some((f) => f.includes("horizontal scroll")), "table scroll must fail")
  assert.ok(failures.some((f) => f.includes("a row is")), "row height must fail")
  assert.ok(failures.some((f) => f.includes("request column only")), "request width must fail")
})

test("a 3px table squeeze fails - the tolerance boundary is real", () => {
  const failures = evaluateProbes([probe({ width: 1101, tab: "Models", activeTab: "models", tableScroll: TOLERANCE_PX + 1 })])
  assert.equal(failures.length, 1)
  assert.ok(failures[0].includes("3px of horizontal scroll"))
})

test("a 2px deviation passes at the tolerance", () => {
  assert.deepEqual(evaluateProbes([probe({ width: 1101, tab: "Models", activeTab: "models", tableScroll: TOLERANCE_PX })]), [])
})

test("the mobile layout at exactly 760 is NOT a failure (R5-B1 regression)", () => {
  const failures = evaluateProbes([
    probe({ width: 760, tab: "Models", activeTab: "models", maxRow: 61, requestWidth: 0, tableScroll: null }),
    probe({ width: 760, maxRow: 61, requestWidth: 0, tableScroll: null })
  ])
  assert.deepEqual(failures, [], "the mobile wrap and the hidden request column are by design at <=760")
})

test("761 is still desktop, so the same values fail there", () => {
  const failures = evaluateProbes([probe({ width: 761, maxRow: 61, requestWidth: 0 })])
  assert.ok(failures.some((f) => f.includes("a row is 61")))
  assert.ok(failures.some((f) => f.includes("request column only 0px")))
  assert.ok(MAX_ROW_PX < 61 && MIN_REQUEST_PX > 0)
})

test("a tab that is not the single visible wrapper fails even if its numbers look clean", () => {
  const hidden = evaluateProbes([probe({ activeTab: "models", visibleTabs: ["models", "activity"] })])
  assert.ok(hidden.some((f) => f.includes("not the single visible wrapper")))
  assert.ok(hidden.some((f) => f.includes("tab wrappers visible")))
})

test("a probe on a hidden wrapper fails via the null activeTab branch", () => {
  const failures = evaluateProbes([probe({ activeTab: null, visibleTabs: ["models"] })])
  assert.ok(failures.some((f) => f.includes("not the single visible wrapper")), "a null activeTab must fail")
})

test("a tab showing a state instead of its root fails", () => {
  const failures = evaluateProbes([probe({ hasRoot: false, stateText: "Evidence payload did not match the shared schema" })])
  assert.ok(failures.some((f) => f.includes("no .page-body in the active wrapper")))
})
