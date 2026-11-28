import assert from "node:assert/strict"
import { test } from "node:test"
import { checkBoards, collectIds } from "./run-board-check.mjs"

test("board check: summary ids and duplicates", () => {
  const tree = { summary: 'Frame "RT1" (M70-0)\n  Frame "RT2" (BH4-0)' }
  assert.deepEqual([...collectIds(tree)].sort(), ["BH4-0", "M70-0"])
})

test("board check: missing board fails, clean map passes", () => {
  const run = { paper: { boards: { RT1: "M70-0", RT2: "BH4-0" } } }
  const ok = checkBoards(run, { summary: "(M70-0) (BH4-0)" })
  assert.deepEqual(ok.missing, [])
  assert.deepEqual(ok.duplicates, [])
  assert.equal(ok.checked, 2)
  const bad = checkBoards({ paper: { boards: { RT1: "M70-0", RTX: "NOPE-0" } } }, { summary: "(M70-0)" })
  assert.deepEqual(bad.missing, [{ key: "RTX", id: "NOPE-0" }])
})

test("board check: one id mapped twice is rejected", () => {
  const result = checkBoards(
    { paper: { boards: { RT1: "M70-0", RT2: "M70-0" } } },
    { summary: "(M70-0)" }
  )
  assert.deepEqual(result.duplicates, ["M70-0"])
})
