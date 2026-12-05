// Run 35 FINAL confirmation scenarios (v35-final). Proves/refutes DEC-35-09.
// Run: node runs/35-context-wiring/recheck/final-confirm.mjs
import fs from "node:fs"
import {
  REAL, DEFAULT_TOOLS, INHERITED, apply, boot, eq, fileOf, freshDir, getSettings,
  putCopy, readOnDisk, save, sha256, spawnChild
} from "./final-harness.mjs"

const realBefore = sha256(REAL)
const realText = fs.readFileSync(REAL, "utf8")
const realDoc = JSON.parse(realText)
const retire = ["code_run", "list_tools"]
const NINE = ["read", "write", "edit", "bash", "grep", "glob", "todo_write", "working_directory", "subagent"]
const REQUIRED_KEPT = [
  "skill", "ask_user_question",
  "mcp__paper__get_basic_info", "mcp__paper__create_artboard", "mcp__paper__write_html",
  "mcp__effect-ui-devtools__list_sessions", "mcp__effect-ui-devtools__get_state",
  "team_task_create", "team_task_update", "team_task_list", "agent_teams"
]
// The names that are outside the page vocabulary and must never be removed.
const MCP_TEAM = REQUIRED_KEPT.filter((name) => !["skill", "ask_user_question"].includes(name))
const checks = []
const check = (id, item, pass, detail) => checks.push({ id, item, pass: pass === true, detail })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const clone = (value) => JSON.parse(JSON.stringify(value))

// ---------------------------------------------------------------------------
// A. Owner's real shape: nine valid ids + code_run + list_tools, rev 15.
// ---------------------------------------------------------------------------
const dirA = freshDir("real")
putCopy(dirA, clone(realDoc))
const fileA = fileOf(dirA)
const bootedA = boot(dirA)
const warningsA = bootedA.warnings.slice()
await sleep(50)
const diskA = readOnDisk(dirA)
const subsetA = diskA.context.toolSubset
const callsA = await spawnChild(bootedA)
const settingsA = await getSettings(bootedA)
const warningsAfterSpawnA = bootedA.warnings.slice()
const childSetA = [...bootedA.inherited]

const warnedA = warningsA.length === 1 ? warningsA[0] : warningsA.join(" | ")
check("A1", "exactly 11 DEFAULT_TOOLS on disk, enabled true, same order", subsetA.enabled === true && eq(subsetA.tools, DEFAULT_TOOLS), subsetA)
check("A2", "rev still 15 after migration", diskA.rev === 15, { rev: diskA.rev })
check("A3", "the 2 retired ids are gone from disk", !subsetA.tools.includes("code_run") && !subsetA.tools.includes("list_tools"), subsetA.tools)
check("A4", "exactly one boot warning", warningsA.length === 1, warningsA)
check("A5", "the warning names both retired ids", warningsA.length === 1 && warningsA[0].includes("code_run") && warningsA[0].includes("list_tools"), warnedA)
check("A6", "the warning says the selection was widened", warningsA.length === 1 && /widen/i.test(warningsA[0]), warnedA)
check("A7", "zero restrict calls on agent/created", callsA.length === 0, callsA)
check("A8", "child retains every required inherited global", REQUIRED_KEPT.every((name) => childSetA.includes(name)), childSetA)
check("A9", "prune + roles survive the migration verbatim", eq(diskA.context.prune, realDoc.context.prune) && eq(diskA.roles, realDoc.roles), { prune: diskA.context.prune, rolesKept: eq(diskA.roles, realDoc.roles) })
check("A10", "served effective.subset.applied is true (selection in force)", settingsA.payload?.effective?.subset?.applied === true, settingsA.payload?.effective?.subset)
const expectedDiskA = clone(realDoc)
expectedDiskA.context.toolSubset = { enabled: true, tools: [...DEFAULT_TOOLS] }
check("A12", "the persisted document differs from Owner's only in the widened toolSubset", eq(diskA, expectedDiskA), { onlySubsetChanged: eq({ ...diskA, context: { ...diskA.context, toolSubset: null } }, { ...expectedDiskA, context: { ...expectedDiskA.context, toolSubset: null } }) })
// idempotency: a second boot is silent and does not rewrite an already-widened file
const bytesA = fs.readFileSync(fileA, "utf8")
const bootedA2 = boot(dirA)
await sleep(50)
const bytesA2 = fs.readFileSync(fileA, "utf8")
check("A11", "second boot: 0 warnings, byte-identical file (idempotent)", bootedA2.warnings.length === 0 && bytesA === bytesA2, { warnings: bootedA2.warnings, identical: bytesA === bytesA2 })

// ---------------------------------------------------------------------------
// B. Nine valid ids, no retired ids: NOT widened, byte-identical, one restrict
//    whose allow set drops only the page tools not selected.
// ---------------------------------------------------------------------------
const nineDoc = clone(realDoc)
nineDoc.context.toolSubset = { enabled: true, tools: [...NINE] }
const dirB = freshDir("nine")
putCopy(dirB, nineDoc)
const fileB = fileOf(dirB)
const bytesBBefore = fs.readFileSync(fileB, "utf8")
const hashBBefore = sha256(fileB)
const bootedB = boot(dirB)
await sleep(50)
const bytesBAfter = fs.readFileSync(fileB, "utf8")
const warningsB = bootedB.warnings.slice()
const callsB = await spawnChild(bootedB)
const allowB = callsB[0] ?? null
const expectedB = INHERITED.filter((name) => !["skill", "ask_user_question"].includes(name))
check("B1", "no boot warning", warningsB.length === 0, warningsB)
check("B2", "file byte-identical (sha256 unchanged, no widen, no rewrite)", hashBBefore === sha256(fileB) && bytesBBefore === bytesBAfter, { before: hashBBefore, after: sha256(fileB) })
check("B3", "stored selection still exactly the nine ids", eq(readOnDisk(dirB).context.toolSubset, { enabled: true, tools: NINE }), readOnDisk(dirB).context.toolSubset)
check("B4", "exactly one restrict call", callsB.length === 1, callsB)
check("B5", "allow set is inherited minus exactly skill/ask_user_question", eq(allowB, expectedB), { allow: allowB, expected: expectedB })
check("B6", "allow set drops only the two unselected page tools", !allowB?.includes("skill") && !allowB?.includes("ask_user_question") && allowB.filter((name) => !INHERITED.includes(name)).length === 0, allowB)
check("B7", "allow set still contains every mcp__*/team_task_*/agent_teams name", MCP_TEAM.every((name) => allowB?.includes(name)), { allow: allowB, required: MCP_TEAM })
check("B8", "allow set contains all nine selected page tools", NINE.every((name) => allowB?.includes(name)), allowB)

// ---------------------------------------------------------------------------
// C. Only retired ids: disabled subset, empty tools, no restrict call.
// ---------------------------------------------------------------------------
const deadDoc = clone(realDoc)
deadDoc.context.toolSubset = { enabled: true, tools: [...retire] }
const dirC = freshDir("dead")
putCopy(dirC, deadDoc)
const bootedC = boot(dirC)
await sleep(50)
const diskC = readOnDisk(dirC)
const warningsC = bootedC.warnings.slice()
const callsC = await spawnChild(bootedC)
check("C1", "subset is enabled:false and tools:[] on disk", diskC.context.toolSubset.enabled === false && eq(diskC.context.toolSubset.tools, []), diskC.context.toolSubset)
check("C2", "rev still 15", diskC.rev === 15, { rev: diskC.rev })
check("C3", "zero restrict calls", callsC.length === 0, callsC)
check("C4", "one warning names the retired ids and says OFF", warningsC.length === 1 && warningsC[0].includes("code_run") && warningsC[0].includes("list_tools") && /OFF/.test(warningsC[0]), warningsC)

// ---------------------------------------------------------------------------
// D. Residual probe: a hand-edited narrow selection that names an id the boot
//    view does not know (a tool registered later, a typo) — is it widened too?
// ---------------------------------------------------------------------------
const unknownDoc = clone(realDoc)
unknownDoc.context.toolSubset = { enabled: true, tools: ["read", "bash", "tool_that_is_not_live_or_page"] }
const dirD = freshDir("unknown")
putCopy(dirD, unknownDoc)
const bootedD = boot(dirD)
await sleep(50)
const diskD = readOnDisk(dirD)
const callsD = await spawnChild(bootedD)
const widenedD = eq([...new Set(diskD.context.toolSubset.tools)].sort(), [...DEFAULT_TOOLS].sort())
check("D1", "RESIDUAL: any unknown non-page id also triggers the widening (intentional [read,bash] selection is lost)", widenedD && callsD.length === 0, { warnings: bootedD.warnings, subset: diskD.context.toolSubset, restrictCalls: callsD })

// ---------------------------------------------------------------------------
const realAfter = sha256(REAL)
check("S1", "Owner's real settings-pages.json sha256 unchanged", realBefore === realAfter, { before: realBefore, after: realAfter })
check("S2", "source file bytes unchanged too", fs.readFileSync(REAL, "utf8") === realText, "bytes")

const result = {
  pass: "v35-final",
  verifiedAt: new Date().toISOString(),
  head: { commit: "8bdc2bc", codeCommit: "42eefb3" },
  inheritedView: INHERITED,
  realSource: { sha256Before: realBefore, sha256After: realAfter },
  A: { warnings: warningsA, warningsAfterSpawn: warningsAfterSpawnA, subset: subsetA, rev: diskA.rev, restrictCalls: callsA, childInherited: childSetA, effective: settingsA.payload?.effective?.subset },
  B: { warnings: warningsB, subset: readOnDisk(dirB).context.toolSubset, restrictCalls: callsB, allow: allowB, expectedAllow: expectedB, sha256Before: hashBBefore, sha256After: sha256(fileB) },
  C: { warnings: warningsC, subset: diskC.context.toolSubset, restrictCalls: callsC },
  D: { warnings: bootedD.warnings, subset: diskD.context.toolSubset, restrictCalls: callsD, widened: widenedD },
  checks,
  allPass: checks.every((entry) => entry.pass)
}
const out = save("final-confirm.json", result)
console.log(JSON.stringify(result, null, 2))
console.log("\nEVIDENCE " + out)
if (!result.allPass) process.exitCode = 1
