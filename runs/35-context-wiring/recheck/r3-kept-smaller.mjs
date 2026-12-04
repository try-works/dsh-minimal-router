// DEC-35-06 recheck: a replacement never grows the body. trigger "always" with
// a 10-char body must keep the original and record kind "kept-smaller" with the
// attempted size; a 4,000-char body in reference mode must really be reduced and
// carry no kind.
import fs from "node:fs"
import path from "node:path"
import { REAL_SETTINGS, bootHost, report, runSubagentResult, saveJson, tempDir, writeDocument } from "./harness.mjs"

const checks = []
const add = (id, expectation, observed, pass) => checks.push({ id, expectation, observed, pass })
const source = JSON.parse(fs.readFileSync(REAL_SETTINGS, "utf8"))
const doc = (prune) => ({
  ...source,
  context: { ...source.context, toolSubset: { enabled: false, tools: [] }, prune: { ...source.context.prune, ...prune } }
})

// --- A. trigger "always" with a 10-character body ----------------------------
const dirA = tempDir("always-small")
writeDocument(dirA, doc({ mode: "reference", trigger: "always", trimAbove: 20000 }))
const hostA = bootHost(dirA)
const small = await runSubagentResult(hostA, "0123456789", { callId: "call-small" })
const rowA = hostA.auditRows[0] ?? null
add("A1.no-replacement", "a 10-char result is not replaced (no content on the decision)",
  { replaced: small.replaced, content: small.decision?.content }, small.replaced === false)
add("A2.kind", "the row records kind kept-smaller",
  rowA?.kind, rowA?.kind === "kept-smaller")
add("A3.charsAfter", "charsAfter equals the body length (10)",
  rowA?.charsAfter, rowA?.charsAfter === 10)
add("A4.attempted", "attemptedCharsAfter records the rejected/larger pointer size",
  rowA?.attemptedCharsAfter,
  Number.isInteger(rowA?.attemptedCharsAfter) && rowA.attemptedCharsAfter > 10)
add("A5.charsBefore-mode", "charsBefore 10, mode reference, the document decided",
  { charsBefore: rowA?.charsBefore, mode: rowA?.mode, effectiveMode: rowA?.effectiveMode, trigger: rowA?.trigger, modeSource: rowA?.modeSource },
  rowA?.charsBefore === 10 && rowA?.mode === "reference" && rowA?.effectiveMode === "reference" &&
    rowA?.trigger === "always" && rowA?.modeSource === "document")

// --- B. a 4,000-character body in reference mode is really reduced -----------
const dirB = tempDir("reference-4000")
writeDocument(dirB, doc({ mode: "reference", trigger: "auto", trimAbove: 1000, keepHead: 500, keepTail: 200 }))
const hostB = bootHost(dirB)
const body = "B".repeat(4000)
const big = await runSubagentResult(hostB, body, { callId: "call-big" })
const rowB = hostB.auditRows[0] ?? null
const seen = big.seen ?? ""
add("B1.replaced", "the 4,000-char body is replaced by the reference pointer",
  { replaced: big.replaced, seenChars: [...seen].length, prefix: seen.slice(0, 40) },
  big.replaced === true && [...seen].length < 4000 && seen.startsWith("[tool result pruned: reference]"))
add("B2.kind-absent", "the row carries no kind", rowB?.kind === undefined ? null : rowB?.kind, rowB !== null && !("kind" in rowB))
add("B3.row", "row mode reference, charsAfter == the pointer length, spill retained",
  { mode: rowB?.mode, charsBefore: rowB?.charsBefore, charsAfter: rowB?.charsAfter, spillPath: rowB?.spillPath },
  rowB?.mode === "reference" && rowB?.charsBefore === 4000 && rowB?.charsAfter === [...seen].length &&
    typeof rowB?.spillPath === "string" && fs.existsSync(rowB.spillPath) && fs.statSync(rowB.spillPath).size === 4000)

const result = {
  A: { dir: dirA, decision: small.decision, row: rowA },
  B: { dir: dirB, row: rowB, seenChars: [...seen].length, spill: rowB?.spillPath ? fs.statSync(rowB.spillPath).size : null },
  verdict: report("DEC-35-06", checks)
}
saveJson("r3-kept-smaller.json", result)
console.log(JSON.stringify(result.verdict, null, 2))
