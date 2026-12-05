import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createToolResultPruner,
  resolveBudget,
  DEFAULT_BUDGET,
  TRIM_MARKER,
  codePointLength
} from "./tool-result-pruner.js"

const NOW = "2026-11-30T00:00:00.000Z"
const longBody = "x".repeat(50000) + "\nCANARY-IDENTIFIER-9F3A\n" + "y".repeat(50000)
const shortBody = "a short tool result"

const result = (overrides = {}) => ({
  tool: "read",
  sessionId: "session-child-1",
  subagent: true,
  body: longBody,
  ...overrides
})

const make = (options = {}) =>
  createToolResultPruner({ now: () => NOW, ...options })

test("defaults: mode off, budgets 20000/10000/4000 chars", () => {
  const pruner = make()
  assert.equal(pruner.mode, "off")
  assert.deepEqual(
    { maxChars: pruner.maxChars, headChars: pruner.headChars, tailChars: pruner.tailChars },
    DEFAULT_BUDGET
  )
  assert.deepEqual(DEFAULT_BUDGET, { maxChars: 20000, headChars: 10000, tailChars: 4000 })
})

test("an unknown mode is reported, not silently swallowed", async () => {
  const pruner = make({ mode: "bogus-mode" })
  assert.equal(pruner.mode, "off")
  assert.equal(pruner.invalidMode, true)
  assert.equal(pruner.requestedMode, "bogus-mode")
  const { result: out, audit } = await pruner.apply(result())
  assert.equal(out.body, longBody)
  assert.equal(audit.mode, "off")
  assert.equal(make({ mode: "headTail" }).invalidMode, false)
})

test("off mode leaves the body untouched with an off audit row", async () => {
  const { result: out, audit } = await make().apply(result())
  assert.equal(out.body, longBody)
  assert.equal(audit.mode, "off")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("a non-subagent result is returned untouched with mode skipped", async () => {
  const { result: out, audit } = await make({ mode: "reference" }).apply(result({ subagent: false }))
  assert.equal(out.body, longBody)
  assert.equal(audit.mode, "skipped")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("a subagent result below the threshold is untouched with mode below-threshold", async () => {
  const { result: out, audit } = await make({ mode: "headTail" }).apply(result({ body: shortBody }))
  assert.equal(out.body, shortBody)
  assert.equal(audit.mode, "below-threshold")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("headTail keeps head + trim marker + tail and shrinks the body", async () => {
  const { result: out, audit } = await make({ mode: "headTail" }).apply(result())
  assert.equal(audit.mode, "headTail")
  assert.ok(out.body.startsWith("x".repeat(10000)), "starts with the retained head")
  assert.ok(out.body.endsWith("y".repeat(4000)), "ends with the retained tail")
  assert.ok(out.body.includes(TRIM_MARKER), "contains the trim marker")
  assert.ok(out.body.length < longBody.length, "is smaller than the original")
  assert.ok(audit.charsAfter < audit.charsBefore)
})

test("reference with a spill writer names the retrievable path and records it", async () => {
  const spilled = []
  const spill = async (body, meta) => {
    spilled.push({ body, meta })
    return "/tmp/spill/read-session-child-1.txt"
  }
  const { result: out, audit } = await make({ mode: "reference", spill }).apply(result())
  assert.equal(audit.mode, "reference")
  assert.equal(audit.spillPath, "/tmp/spill/read-session-child-1.txt")
  assert.equal(spilled.length, 1)
  assert.equal(spilled[0].body, longBody, "spills the full body")
  assert.equal(spilled[0].meta.tool, "read")
  assert.ok(out.body.includes("/tmp/spill/read-session-child-1.txt"), "names the path")
  assert.ok(out.body.includes("session-child-1"), "names the session")
  assert.ok(!out.body.includes("CANARY-IDENTIFIER-9F3A"), "never copies the body")
  assert.ok(out.body.length < longBody.length, "is much smaller than the original")
})

test("reference without a spill writer is honestly unretained (F-24-01)", async () => {
  const { result: out, audit } = await make({ mode: "reference" }).apply(result())
  assert.equal(audit.mode, "reference-unretained")
  assert.ok(out.body.includes("NOT retained"), "says the text did not survive")
  assert.ok(!out.body.includes("CANARY-IDENTIFIER-9F3A"), "never copies the body")
})

test("a spill that yields no path fails open to the original body", async () => {
  const spill = async () => null
  const { result: out, audit } = await make({ mode: "reference", spill }).apply(result())
  assert.equal(out.body, longBody, "keeps the original rather than claiming a reference")
  assert.equal(audit.mode, "reference-spill-failed")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("summarise calls the injected summarise and keeps its summary", async () => {
  const calls = []
  const summarise = async (body) => {
    calls.push(body)
    return "summary retaining CANARY-IDENTIFIER-9F3A"
  }
  const { result: out, audit } = await make({ mode: "summarise", summarise }).apply(result())
  assert.equal(audit.mode, "summarise")
  assert.equal(out.body, "summary retaining CANARY-IDENTIFIER-9F3A")
  assert.equal(calls.length, 1)
  assert.equal(calls[0], longBody, "passes the full body to the summarise function")
})

test("summarise-unavailable returns the original when no summarise is provided", async () => {
  const { result: out, audit } = await make({ mode: "summarise" }).apply(result())
  assert.equal(out.body, longBody)
  assert.equal(audit.mode, "summarise-unavailable")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("summarise-unavailable returns the original when summarise resolves to null", async () => {
  const { result: out, audit } = await make({ mode: "summarise", summarise: async () => null }).apply(result())
  assert.equal(out.body, longBody)
  assert.equal(audit.mode, "summarise-unavailable")
})

test("a throwing summarise fails open and records an error audit row", async () => {
  const boom = new Error("remote model unreachable")
  const { result: out, audit } = await make({ mode: "summarise", summarise: async () => { throw boom } }).apply(result())
  assert.equal(out.body, longBody, "returns the original body")
  assert.equal(audit.mode, "error")
  assert.equal(audit.error, "remote model unreachable")
  assert.equal(audit.charsAfter, audit.charsBefore)
})

test("audit row shape matches DEC-24-09", async () => {
  const { audit } = await make({ mode: "headTail" }).apply(result({ callId: "call-1" }))
  assert.deepEqual(
    Object.keys(audit).sort(),
    ["at", "charsAfter", "charsBefore", "mode", "sessionId", "subagent", "tool"].sort()
  )
  assert.equal(audit.at, NOW)
  assert.equal(audit.tool, "read")
  assert.equal(audit.sessionId, "session-child-1")
  assert.equal(audit.subagent, true)
  assert.equal(typeof audit.charsBefore, "number")
  assert.equal(typeof audit.charsAfter, "number")
  assert.equal(audit.mode, "headTail")
})

test("codePointLength counts Unicode code points without splitting surrogates", () => {
  assert.equal(codePointLength("abc"), 3)
  assert.equal(codePointLength("👍"), 1)
  assert.equal(codePointLength("a👍b"), 3)
})

test("summarise appends a deterministic identifier index when preserve is provided", async () => {
  const summarise = async () => "condensed body without identifiers"
  const preserve = (body) => (String(body).match(/ID-\d{4}/g) ?? []).slice(0, 3)
  const { result: out, audit } = await make({ mode: "summarise", summarise, preserve }).apply(
    result({ body: "ID-1000 ID-1137 ID-1274 " + "x".repeat(40000) })
  )
  assert.equal(audit.mode, "summarise")
  assert.ok(out.body.startsWith("condensed body without identifiers"), "keeps the summary")
  assert.ok(out.body.includes("Identifiers preserved: ID-1000 ID-1137 ID-1274"), "appends the deterministic index")
})

// Window-relative budget (Owner 2026-11-30): a fixed 20,000-char trigger is most of
// an 8,192-token window, so the trigger has to follow the window.
test("an 8192-token window derives an 8192-char trigger with 5:2 head/tail", () => {
  const budget = resolveBudget({ contextWindow: 8192 })
  assert.equal(budget.maxChars, 8192)
  assert.equal(budget.headChars, 4096)
  assert.equal(budget.tailChars, 1638)
  assert.equal(budget.source, "context-window")
})

test("a 1M-token window clamps to the shipped 20000-char budget", () => {
  const budget = resolveBudget({ contextWindow: 1048576 })
  assert.equal(budget.maxChars, DEFAULT_BUDGET.maxChars)
  assert.equal(budget.source, "context-window")
})

test("a tiny window does not derive a trigger below the 2000-char floor", () => {
  const budget = resolveBudget({ contextWindow: 1000 })
  assert.equal(budget.maxChars, 2000)
})

test("an explicit maxChars or head/tail wins over the derivation", () => {
  const budget = resolveBudget({ contextWindow: 8192, maxChars: 1500, headChars: 800, tailChars: 300 })
  assert.deepEqual({ maxChars: budget.maxChars, headChars: budget.headChars, tailChars: budget.tailChars, source: budget.source }, { maxChars: 1500, headChars: 800, tailChars: 300, source: "config" })
})

test("no window and no override falls back to the default budget", () => {
  const budget = resolveBudget({})
  assert.equal(budget.maxChars, DEFAULT_BUDGET.maxChars)
  assert.equal(budget.source, "default")
  assert.equal(budget.headChars, 10000)
  assert.equal(budget.tailChars, 4000)
})

test("the derived budget is what the pruner actually applies", async () => {
  const budget = resolveBudget({ contextWindow: 8192 })
  const pruner = make({ mode: "headTail", maxChars: budget.maxChars, headChars: budget.headChars, tailChars: budget.tailChars })
  const body = "x".repeat(9000)
  const { audit } = await pruner.apply(result({ body }))
  assert.equal(audit.mode, "headTail")
  const small = await pruner.apply(result({ body: "x".repeat(budget.maxChars - 1) }))
  assert.equal(small.audit.mode, "below-threshold")
})

// V-24-01: an unknown mode must leave a trace in the audit row, not just a log line.
test("an unknown mode records requestedMode and invalidMode in the audit row", async () => {
  const pruner = make({ mode: "nonsense" })
  const { audit } = await pruner.apply(result({ body: "y".repeat(25000) }))
  assert.equal(audit.mode, "off")
  assert.equal(audit.invalidMode, true)
  assert.equal(audit.requestedMode, "nonsense")
  assert.equal(audit.charsBefore, 25000)
  assert.equal(audit.charsAfter, 25000)
})
