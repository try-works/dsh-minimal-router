// DEC-35-05 recheck: an unknown prune mode keeps the stored document, warns
// once, and disables pruning with reason "unknown mode <x>"; a document with an
// unknown mode AND a genuinely invalid other field still falls back to defaults.
import fs from "node:fs"
import path from "node:path"
import {
  REAL_SETTINGS, bootHost, deepEqual, getSettings, readOnDisk, report, runSubagentResult,
  saveJson, tempDir, writeDocument
} from "./harness.mjs"

const checks = []
const add = (id, expectation, observed, pass) => checks.push({ id, expectation, observed, pass })
const source = JSON.parse(fs.readFileSync(REAL_SETTINGS, "utf8"))
const bigBody = (tag) => tag + "-" + "x".repeat(30_000)

// Owner's document with a VALID subset (so boot does no migration) and a typo mode.
const bogus = {
  ...source,
  context: {
    ...source.context,
    toolSubset: { enabled: true, tools: ["read", "bash"] },
    prune: { ...source.context.prune, mode: "bogus-mode" }
  }
}
const dir = tempDir("bogus-mode")
writeDocument(dir, bogus)
const bytesBefore = fs.readFileSync(path.join(dir, "settings-pages.json"), "utf8")
const host = bootHost(dir)
const bootWarnings = [...host.warnings]
const served = await getSettings(host)
const runs = []
for (let i = 0; i < 3; i += 1) runs.push(await runSubagentResult(host, bigBody("result-" + i), { callId: "call-bogus-" + i }))
const bytesAfter = fs.readFileSync(path.join(dir, "settings-pages.json"), "utf8")
const disk = readOnDisk(dir)

add("1.document-kept", "the stored document is kept: rev " + source.rev + ", mode still bogus-mode, file byte-identical",
  { rev: disk.rev, mode: disk.context?.prune?.mode, fileUnchanged: bytesAfter === bytesBefore },
  disk.rev === source.rev && disk.context?.prune?.mode === "bogus-mode" && bytesAfter === bytesBefore)
add("2.one-warning", "exactly one warning, the unknown-mode sentence",
  bootWarnings,
  bootWarnings.length === 1 && bootWarnings[0] === 'router: unknown prune mode "bogus-mode" - the tool-result pruner is OFF')
add("3.pruning-off", "effective.prune.enabled false, mode off",
  served.payload?.effective?.prune,
  served.payload?.effective?.prune?.enabled === false && served.payload?.effective?.prune?.mode === "off")
add("4.reason", "effective.prune.reason is exactly 'unknown mode bogus-mode'",
  served.payload?.effective?.prune?.reason, served.payload?.effective?.prune?.reason === "unknown mode bogus-mode")
add("5.zero-rows", "three 30k-char subagent results: 0 audit rows, 0 replacements",
  { rows: host.auditRows.length, replaced: runs.map((r) => r.replaced) },
  host.auditRows.length === 0 && runs.every((r) => r.replaced === false))
add("6.still-one-warning", "still exactly one warning after the three results",
  host.warnings, host.warnings.length === 1 && host.warnings[0] === bootWarnings[0])
add("7.roles-intact", "roles and the rest of the context are the stored ones",
  { roles: deepEqual(served.payload?.roles, source.roles), lazySummary: deepEqual(served.payload?.context?.lazySummary, source.context.lazySummary),
    trimAbove: served.payload?.context?.prune?.trimAbove },
  deepEqual(served.payload?.roles, source.roles) && served.payload?.context?.prune?.trimAbove === source.context.prune.trimAbove)

// --- an unknown mode plus another invalid field still falls back to defaults --
const badShape = JSON.parse(JSON.stringify(bogus))
badShape.context.prune.trigger = "sometimes"
badShape.rev = 9
const dirBad = tempDir("bogus-plus-invalid")
writeDocument(dirBad, badShape)
const hostBad = bootHost(dirBad)
const badWarnings = [...hostBad.warnings]
const servedBad = await getSettings(hostBad)
const runBad = await runSubagentResult(hostBad, bigBody("result-bad"), { callId: "call-bad-0" })
add("8.fallback-defaults", "a second invalid field falls back to the defaults (rev 1, mode reference) with no unknown-mode warning",
  { warnings: badWarnings, rev: servedBad.payload?.rev, mode: servedBad.payload?.context?.prune?.mode,
    effective: servedBad.payload?.effective?.prune },
  badWarnings.length === 0 && servedBad.payload?.rev === 1 &&
    servedBad.payload?.context?.prune?.mode === "reference" &&
    servedBad.payload?.effective?.prune?.reason !== "unknown mode bogus-mode")
add("9.defaults-prune", "the default reference pruner then runs on a 30k result",
  { replaced: runBad.replaced, rows: hostBad.auditRows.length, modes: hostBad.auditRows.map((r) => r.mode) },
  runBad.replaced === true && hostBad.auditRows.length === 1 && hostBad.auditRows[0]?.mode === "reference")

const result = {
  A: { dir, storedMode: disk.context?.prune?.mode, rev: disk.rev, warnings: bootWarnings, servedEffective: served.payload?.effective,
       auditRows: host.auditRows, replaced: runs.map((r) => r.replaced) },
  B: { dir: dirBad, warnings: badWarnings, servedRev: servedBad.payload?.rev, servedMode: servedBad.payload?.context?.prune?.mode,
       servedEffective: servedBad.payload?.effective, auditRows: hostBad.auditRows },
  verdict: report("DEC-35-05", checks)
}
saveJson("r2-unknown-mode.json", result)
console.log(JSON.stringify(result.verdict, null, 2))
