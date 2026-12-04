import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { WIDTHS } from "./layout-rules.mjs"

// The harness can only catch what it samples. This guard reads the Router CSS and
// fails when a @media breakpoint exists that WIDTHS does not bracket on both sides,
// so adding a breakpoint without adding widths cannot slip through (review R6).
// Run 34 P4: the state grammar (and its 620/560 max-widths) moved to
// StateComponent.ts, so the guard reads both sources; WIDTHS already samples
// every width the union creates.
const css = readFileSync("packages/ui/src/EvidencePages.ts", "utf8") + "\n" + readFileSync("packages/ui/src/StateComponent.ts", "utf8")
// Only real @media breakpoints: a max-width on a text measure (the state
// message's 330px, the state block's 620px) is not a viewport breakpoint.
const breakpoints = [...css.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/g)].map((match) => Number(match[1]))
const unique = [...new Set(breakpoints)].sort((a, b) => b - a)

test("the CSS has the breakpoints this guard is written for", () => {
  // P6 repair: the 1360px evidence breakpoint retired with the Models rebuild
  // (the Catalogue fits 1180 without a column drop), so the guard now pins the
  // four live budgets. WIDTHS keeps its 1360/1361 samples.
  assert.deepEqual(unique, [1180, 1100, 900, 760], "update WIDTHS and this assertion together")
})

test("WIDTHS brackets every breakpoint on both sides", () => {
  const missing = []
  for (const width of unique) {
    if (!WIDTHS.includes(width)) missing.push(width + " (the breakpoint itself)")
    if (!WIDTHS.includes(width + 1)) missing.push(width + 1 + " (just above " + width + ")")
  }
  assert.deepEqual(missing, [], "WIDTHS must sample each breakpoint and the width just above it: missing " + missing.join(", "))
})

test("WIDTHS includes the reference widths", () => {
  for (const width of [1440, 1280, 1024, 929, 390]) assert.ok(WIDTHS.includes(width), "missing reference width " + width)
})
