// DEC-35-04 recheck: a saved tool subset from the old tool vocabulary is
// DISABLED (never narrowed); an already-valid subset is still enforced; the
// residual F-35-01 (a file already narrowed to the nine old page ids) is
// measured, not argued.
import fs from "node:fs"
import path from "node:path"
import {
  DEFAULT_GLOBAL_NAMES, REAL_SETTINGS, bootHost, createSubagent, deepEqual,
  getSettings, readOnDisk, report, saveJson, sha256, statMtime, tempDir, writeDocument
} from "./harness.mjs"

const checks = []
const add = (id, expectation, observed, pass) => checks.push({ id, expectation, observed, pass })
const sourceHashBefore = sha256(REAL_SETTINGS)
const sourceMtimeBefore = statMtime(REAL_SETTINGS)
const source = JSON.parse(fs.readFileSync(REAL_SETTINGS, "utf8"))
const NINE_VALID = ["read", "write", "edit", "bash", "grep", "glob", "todo_write", "working_directory", "subagent"]

// --- A. boot the shipped entry with a copy of Owner's real document -----------
const dirA = tempDir("real")
const fileA = path.join(dirA, "settings-pages.json")
fs.copyFileSync(REAL_SETTINGS, fileA)
const hostA = bootHost(dirA)
const bootWarningsA = [...hostA.warnings]
const diskA = readOnDisk(dirA)
const servedA = await getSettings(hostA)
const spawnA1 = await createSubagent(hostA, hostA.childNames, "child-A-1")
const spawnA2 = await createSubagent(hostA, hostA.childNames, "child-A-2")

add("A1.warning-count", "exactly one boot warning", bootWarningsA, bootWarningsA.length === 1)
add("A1.warning-text", "names code_run and list_tools",
  bootWarningsA[0] ?? null,
  typeof bootWarningsA[0] === "string" && bootWarningsA[0].includes("code_run") && bootWarningsA[0].includes("list_tools"))
add("A2.persisted-subset", "{enabled:false, tools:[]}",
  diskA.context?.toolSubset,
  deepEqual(diskA.context?.toolSubset, { enabled: false, tools: [] }))
add("A3.rev", "rev unchanged = " + source.rev, diskA.rev, diskA.rev === source.rev)
add("A4.prune-intact", "prune deep-equal to the source document",
  diskA.context?.prune, deepEqual(diskA.context?.prune, source.context?.prune))
add("A5.roles-intact", "roles deep-equal to the source document",
  diskA.roles, deepEqual(diskA.roles, source.roles))
add("A6.effective", "served effective.subset.applied is false",
  servedA.payload?.effective?.subset, servedA.payload?.effective?.subset?.applied === false)
add("A7.restrict-zero", "0 restrict() calls across two subagent creations",
  { calls: hostA.restrictCalls, warningsAfterSpawns: hostA.warnings },
  hostA.restrictCalls.length === 0 && hostA.warnings.length === 1)
add("A8.child-keeps", "the child view still holds skill/ask_user_question/mcp_*/team tools",
  [...hostA.childNames].filter((n) => /skill|ask_user_question|mcp__|team_task|agent_teams/.test(n)),
  [...hostA.childNames].filter((n) => /skill|ask_user_question|mcp__|team_task|agent_teams/.test(n)).length >= 7)
add("A9.source-untouched", "Owner's real file sha256 and mtime unchanged",
  { hash: sha256(REAL_SETTINGS), mtime: statMtime(REAL_SETTINGS) },
  sha256(REAL_SETTINGS) === sourceHashBefore && statMtime(REAL_SETTINGS) === sourceMtimeBefore)
// Idempotence: a second boot on the migrated copy must be silent and byte-stable.
const bytesA = fs.readFileSync(fileA, "utf8")
const hostA2 = bootHost(dirA)
add("A10.idempotent", "second boot: 0 warnings, byte-identical file",
  { warnings: hostA2.warnings, identical: fs.readFileSync(fileA, "utf8") === bytesA },
  hostA2.warnings.length === 0 && fs.readFileSync(fileA, "utf8") === bytesA)

// --- B. an already-valid subset is still enforced ----------------------------
const dirB = tempDir("valid")
writeDocument(dirB, {
  ...source,
  context: { ...source.context, toolSubset: { enabled: true, tools: ["read", "bash"] } }
})
const hostB = bootHost(dirB)
const bootWarningsB = [...hostB.warnings]
const spawnB = await createSubagent(hostB, hostB.childNames, "child-B-1")
add("B1.no-migration-warning", "0 boot warnings for a valid subset", bootWarningsB, bootWarningsB.length === 0)
add("B2.enforced", "restrict called once with only the existing ids",
  spawnB.calls, spawnB.calls.length === 1 && deepEqual(spawnB.calls[0].allow, ["read", "bash"]))
// B3: an id that exists in the host box but not in this child's view is filtered.
const childViewNoBash = [...hostB.childNames].filter((n) => n !== "bash")
const spawnB2 = await createSubagent(hostB, childViewNoBash, "child-B-2")
add("B3.filtered", "restrict allow drops the id this child cannot restrict, one warning",
  { calls: spawnB2.calls, warnings: hostB.warnings },
  spawnB2.calls.length === 1 && deepEqual(spawnB2.calls[0].allow, ["read"]) &&
    hostB.warnings.some((w) => w.includes('ignores "bash"')))

// --- C. residual F-35-01: a file already narrowed to the nine old page ids ---
const dirC = tempDir("nine")
writeDocument(dirC, {
  ...source,
  context: { ...source.context, toolSubset: { enabled: true, tools: [...NINE_VALID] } }
})
const hostC = bootHost(dirC)
const bootWarningsC = [...hostC.warnings]
const spawnC = await createSubagent(hostC, hostC.childNames, "child-C-1")
const maskedC = [...hostC.childNames].filter((name) => !NINE_VALID.includes(name)).sort()
add("C1.no-migration", "a nine-valid-id subset triggers no migration warning", bootWarningsC, bootWarningsC.length === 0)
add("C2.enforced", "restrict({allow: nine ids}) is called", spawnC.calls,
  spawnC.calls.length === 1 && deepEqual([...spawnC.calls[0].allow].sort(), [...NINE_VALID].sort()))
add("C3.masked", "the allow-list hides every non-page tool from the child", maskedC, maskedC.length > 0)

// --- C2. the shipped defaults are the same shape: 11 page ids, enforced ------
const dirD = tempDir("defaults")
const hostD = bootHost(dirD)
const spawnD = await createSubagent(hostD, hostD.childNames, "child-D-1")
const defaultAllow = spawnD.calls[0]?.allow ?? []
const maskedD = [...hostD.childNames].filter((name) => !defaultAllow.includes(name)).sort()
add("D1.defaults-enforced", "a fresh dataDir enforces its default 11-id subset", spawnD.calls, spawnD.calls.length === 1)
add("D2.defaults-masked", "the default subset hides mcp_*/team tools from every child", maskedD, maskedD.length > 0)

const result = {
  source: { file: REAL_SETTINGS, rev: source.rev, subset: source.context.toolSubset, sha256Before: sourceHashBefore, mtimeBefore: sourceMtimeBefore },
  A: { dir: dirA, warnings: bootWarningsA, persisted: diskA.context.toolSubset, rev: diskA.rev, servedEffective: servedA.payload?.effective, restrictCalls: hostA.restrictCalls },
  B: { dir: dirB, bootWarnings: bootWarningsB, warnings: [...hostB.warnings], restrictCalls: hostB.restrictCalls },
  C: { dir: dirC, bootWarnings: bootWarningsC, warnings: [...hostC.warnings], restrictCalls: hostC.restrictCalls, masked: maskedC },
  D: { dir: dirD, warnings: hostD.warnings, restrictCalls: hostD.restrictCalls, masked: maskedD },
  verdict: report("DEC-35-04", checks)
}
saveJson("r1-subset.json", result)
console.log(JSON.stringify(result.verdict, null, 2))
console.log("MASKED (nine-id residual):", JSON.stringify(maskedC))
console.log("MASKED (defaults):", JSON.stringify(maskedD))
