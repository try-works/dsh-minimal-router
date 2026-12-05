// Second pass for DEC-35-07 (554f37f): the tool subset is SUBTRACTIVE over the
// page vocabulary. Boots the shipped entry against copies of Owner's real
// document and checks the exact allow set, the no-call cases and the migration.
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import {
  REPO, REAL_SETTINGS, bootHost, createSubagent, deepEqual, getSettings,
  readOnDisk, report, saveJson, sha256, tempDir, writeDocument
} from "./harness.mjs"

const store = await import(pathToFileURL(path.join(REPO, "packages/plugin/lib/settings-store.js")).href)
const PAGE_TOOLS = [...store.DEFAULT_TOOLS]
const MCP_PAPER = ["mcp__paper__get_basic_info", "mcp__paper__create_artboard", "mcp__paper__write_html"]
const MCP_DEVTOOLS = ["mcp__effect-ui-devtools__list_sessions", "mcp__effect-ui-devtools__get_state"]
const TEAM = ["team_task_create", "team_task_update", "team_task_list", "agent_teams"]
const NINE = ["read", "write", "edit", "bash", "grep", "glob", "todo_write", "working_directory", "subagent"]

const checks = []
const add = (id, expectation, observed, pass) => checks.push({ id, expectation, observed, pass })
const source = JSON.parse(fs.readFileSync(REAL_SETTINGS, "utf8"))
const sourceHash = sha256(REAL_SETTINGS)
const withSubset = (tools, enabled = true) => ({
  ...source,
  context: { ...source.context, toolSubset: { enabled, tools: [...tools] } }
})

// --- 1. a selection that deselects bash --------------------------------------
const noBash = PAGE_TOOLS.filter((name) => name !== "bash")   // 10 page ids
const dirA = tempDir("subtract-bash")
writeDocument(dirA, withSubset(noBash))
const hostA = bootHost(dirA)
const bootA = [...hostA.warnings]
const spawnA = await createSubagent(hostA, hostA.childNames, "child-A")
const allowA = spawnA.calls[0]?.allow ?? []
add("1.call", "exactly one restrict() call", spawnA.calls.length, spawnA.calls.length === 1)
add("1.bash-out", "the allow set does NOT contain bash", allowA.includes("bash"), allowA.includes("bash") === false)
add("1.mcp-team-in", "the allow set contains every mcp__paper__*, mcp__effect-ui-devtools__*, team_task_* and agent_teams name",
  { paper: MCP_PAPER.filter((n) => allowA.includes(n)), devtools: MCP_DEVTOOLS.filter((n) => allowA.includes(n)), team: TEAM.filter((n) => allowA.includes(n)) },
  [...MCP_PAPER, ...MCP_DEVTOOLS, ...TEAM].every((n) => allowA.includes(n)))
add("1.subtraction-exact", "allow equals the inherited view minus bash (nothing else removed)",
  { allow: allowA, expected: [...hostA.childNames].filter((n) => n !== "bash") },
  deepEqual(allowA, [...hostA.childNames].filter((n) => n !== "bash")))
add("1.boot-silent", "0 boot warnings for a valid in-page selection", bootA, bootA.length === 0)

// --- 2. a selection listing all 11 page tools --------------------------------
const dirB = tempDir("all-page-tools")
writeDocument(dirB, withSubset(PAGE_TOOLS))
const hostB = bootHost(dirB)
const bootB = [...hostB.warnings]
const spawnB = await createSubagent(hostB, hostB.childNames, "child-B")
add("2.zero-calls", "0 restrict() calls when nothing is deselected",
  { calls: spawnB.calls, warnings: hostB.warnings }, spawnB.calls.length === 0)
add("2.silent", "0 boot warnings", bootB, bootB.length === 0)
const servedB = await getSettings(hostB)
add("2.effective-applied", "the served effective block still reports the selection as applied (it is in force, it just removes nothing)",
  servedB.payload?.effective?.subset, servedB.payload?.effective?.subset?.applied === true)

// --- 3. Owner's real document migrates to the kept nine, enabled -------------
const dirC = tempDir("real-migrate")
const fileC = path.join(dirC, "settings-pages.json")
fs.copyFileSync(REAL_SETTINGS, fileC)
const hostC = bootHost(dirC)
const bootC = [...hostC.warnings]
const diskC = readOnDisk(dirC)
const servedC = await getSettings(hostC)
const spawnC = await createSubagent(hostC, hostC.childNames, "child-C")
const allowC = spawnC.calls[0]?.allow ?? []
const lostC = [...hostC.childNames].filter((name) => !allowC.includes(name)).sort()
add("3.warning", "exactly one boot warning naming code_run and list_tools",
  bootC, bootC.length === 1 && bootC[0].includes("code_run") && bootC[0].includes("list_tools"))
add("3.persisted", "migrated to {enabled:true, tools:[nine]} at rev 15",
  { subset: diskC.context?.toolSubset, rev: diskC.rev },
  deepEqual(diskC.context?.toolSubset, { enabled: true, tools: NINE }) && diskC.rev === source.rev)
add("3.rest-intact", "prune and roles are the stored ones",
  { prune: deepEqual(diskC.context?.prune, source.context.prune), roles: deepEqual(diskC.roles, source.roles) },
  deepEqual(diskC.context?.prune, source.context.prune) && deepEqual(diskC.roles, source.roles))
add("3.call", "one restrict() call with the exact allow set", spawnC.calls.length, spawnC.calls.length === 1)
add("3.mcp-team-kept", "the child keeps every mcp__paper__*, mcp__effect-ui-devtools__*, team_task_* and agent_teams name",
  { paper: MCP_PAPER.filter((n) => allowC.includes(n)), devtools: MCP_DEVTOOLS.filter((n) => allowC.includes(n)), team: TEAM.filter((n) => allowC.includes(n)) },
  [...MCP_PAPER, ...MCP_DEVTOOLS, ...TEAM].every((n) => allowC.includes(n)))
add("3.lost-exactly-skill-ask", "the child loses exactly skill and ask_user_question", lostC, deepEqual(lostC, ["ask_user_question", "skill"]))
add("3.effective", "served effective.subset.applied true", servedC.payload?.effective?.subset, servedC.payload?.effective?.subset?.applied === true)
const bytesC = fs.readFileSync(fileC, "utf8")
const hostC2 = bootHost(dirC)
add("3.idempotent", "second boot: 0 warnings, byte-identical file",
  { warnings: hostC2.warnings, identical: fs.readFileSync(fileC, "utf8") === bytesC },
  hostC2.warnings.length === 0 && fs.readFileSync(fileC, "utf8") === bytesC)

// --- 2b. the shipped default document (all 11 page tools) ------------------
const dirB2 = tempDir("default-doc")
const hostB2 = bootHost(dirB2)
const spawnB2 = await createSubagent(hostB2, hostB2.childNames, "child-B2")
add("2b.default-no-call", "a fresh dataDir (the shipped default selects all 11 page tools) makes 0 restrict() calls",
  { calls: spawnB2.calls, warnings: hostB2.warnings }, spawnB2.calls.length === 0)

// --- 4. enabled:false makes no call -----------------------------------------
const dirD = tempDir("enabled-false")
writeDocument(dirD, withSubset(NINE, false))
const hostD = bootHost(dirD)
const spawnD = await createSubagent(hostD, hostD.childNames, "child-D")
add("4.no-call", "enabled:false: 0 restrict() calls, 0 warnings",
  { calls: spawnD.calls, warnings: hostD.warnings }, spawnD.calls.length === 0 && hostD.warnings.length === 0)

// --- extras: the no-selectable-id and not-inherited cases -------------------
const dirE = tempDir("only-retired")
writeDocument(dirE, withSubset(["code_run", "list_tools"]))
const hostE = bootHost(dirE)
const spawnE = await createSubagent(hostE, hostE.childNames, "child-E")
add("E.no-call", "a stored list with no usable id migrates OFF (one warning saying nothing is left) and makes 0 restrict() calls",
  { calls: spawnE.calls, warnings: hostE.warnings, persisted: readOnDisk(dirE).context?.toolSubset },
  spawnE.calls.length === 0 && hostE.warnings.length === 1 && hostE.warnings[0].includes("nothing else is left to select") &&
    deepEqual(readOnDisk(dirE).context?.toolSubset, { enabled: false, tools: [] }))
// A non-page id that IS a live tool (hand-edited document, no migration) is
// ignored at spawn with one warning and removes nothing.
const dirE2 = tempDir("non-page-id")
writeDocument(dirE2, withSubset(["read", "mcp__paper__get_basic_info"]))
const hostE2 = bootHost(dirE2)
const spawnE2 = await createSubagent(hostE2, hostE2.childNames, "child-E2")
const allowE2 = spawnE2.calls[0]?.allow ?? []
add("E2.ignored", "a non-page id: one ignored-id warning at spawn and nothing removed by it",
  { calls: spawnE2.calls.length, allow: allowE2, warnings: hostE2.warnings },
  spawnE2.calls.length === 1 && hostE2.warnings.length === 1 && hostE2.warnings[0].includes("not a page tool") &&
    allowE2.includes("mcp__paper__get_basic_info") && allowE2.includes("read"))
const noBashView = [...hostB.childNames].filter((name) => name !== "bash")
const dirF = tempDir("deselect-not-inherited")
writeDocument(dirF, withSubset(noBash))
const hostF = bootHost(dirF)
const spawnF = await createSubagent(hostF, noBashView, "child-F")
add("F.no-call", "a deselected page tool this child does not inherit: 0 calls (nothing to remove)",
  spawnF.calls, spawnF.calls.length === 0)

const result = {
  run: { commit: "554f37f", docSource: REAL_SETTINGS, sourceHashBefore: sourceHash, sourceHashAfter: sha256(REAL_SETTINGS) },
  one: { dir: dirA, bootWarnings: bootA, selection: noBash, allow: allowA },
  two: { dir: dirB, bootWarnings: bootB, selection: PAGE_TOOLS, calls: spawnB.calls, servedEffective: servedB.payload?.effective?.subset },
  twoB: { dir: dirB2, calls: spawnB2.calls },
  three: { dir: dirC, bootWarnings: bootC, persisted: diskC.context?.toolSubset, rev: diskC.rev, allow: allowC, lost: lostC,
           effective: servedC.payload?.effective?.subset },
  four: { dir: dirD, calls: spawnD.calls },
  extras: { onlyRetiredDir: dirE, onlyRetiredCalls: spawnE.calls, onlyRetiredWarnings: hostE.warnings,
            nonPageDir: dirE2, nonPageCalls: spawnE2.calls, nonPageWarnings: hostE2.warnings,
            notInheritedDir: dirF, notInheritedCalls: spawnF.calls },
  verdict: report("DEC-35-07", checks)
}
saveJson("r4-subtractive.json", result)
console.log(JSON.stringify(result.verdict, null, 2))
console.log("ALLOW(no bash):", JSON.stringify(allowA))
console.log("ALLOW(real 9):", JSON.stringify(allowC))
